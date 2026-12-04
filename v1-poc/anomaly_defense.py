"""Défense action par action.
Pour chaque tir adverse : quels grands (>= 7'0") défendaient sur le terrain, et qui l'a contré.
 A. Modèle de contre : P(contré par CE grand | tir), appris sur les autres grands (leave-one-out).
 B. Dissuasion : fréquence et réussite des tirs adverses près du cercle, observées vs attendues
    (attendu = habitudes de l'équipe adverse sur toute la saison ; xFG de la ligue)."""
import glob, numpy as np, pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.model_selection import GroupKFold
WEMBY = 1641705
sh = pd.read_csv("data/shots_league_2025-26.csv")
sh["GID"] = sh.GAME_ID.astype(str).str.zfill(10)
bigs = pd.read_csv("data/bigs_2025-26.csv")[["PLAYER_ID", "PLAYER_NAME"]]
names = dict(zip(bigs.PLAYER_ID, bigs.PLAYER_NAME))
rot = pd.concat([pd.read_csv(f) for f in glob.glob("data/games/*_rot.csv")])
blk = pd.concat([pd.read_csv(f).assign(GID=f.split("\\")[-1].split("/")[-1][:10]) for f in glob.glob("data/games/*_blk.csv")])
games = set(rot.GAME_ID.astype(str).str.zfill(10)) & set(blk.GID)
sh = sh[sh.GID.isin(games)].copy()
print("matchs disponibles:", len(games), "| tirs:", len(sh))

# temps écoulé en dixièmes de seconde (format des rotations)
p, rem = sh.PERIOD, sh.MINUTES_REMAINING * 60 + sh.SECONDS_REMAINING
sh["TT"] = np.where(p <= 4, (p - 1) * 7200 + (720 - rem) * 10, 28800 + (p - 5) * 3000 + (300 - rem) * 10)
def fam(a):
    a = a.lower()
    for k in ["dunk","hook","tip","putback","alley","fadeaway","turnaround","pullup","step back","float","layup","jump"]:
        if k in a: return k
    return "other"
sh["FAM"] = sh.ACTION_TYPE.map(fam); sh["FAM_C"] = sh.FAM.astype("category").cat.codes
sh["IS3"] = (sh.SHOT_TYPE == "3PT Field Goal").astype(int)
sh["RIM"] = (sh.SHOT_ZONE_BASIC == "Restricted Area").astype(int)
X = ["LOC_X", "LOC_Y", "SHOT_DISTANCE", "FAM_C", "IS3", "PERIOD"]

# xFG de la ligue (hors échantillon, par matchs)
sh["xFG"] = 0.0
for tr, te in GroupKFold(5).split(sh, groups=sh.GID):
    m = HistGradientBoostingClassifier(max_iter=200, learning_rate=.05, categorical_features=[3]).fit(sh.iloc[tr][X], sh.iloc[tr].SHOT_MADE_FLAG)
    sh.iloc[te, sh.columns.get_loc("xFG")] = m.predict_proba(sh.iloc[te][X])[:, 1]

# qui défendait : grands du camp adverse présents sur le terrain
rb = rot[rot.PERSON_ID.isin(names)].copy(); rb["GID"] = rb.GAME_ID.astype(str).str.zfill(10)
pairs = sh[["GID", "GAME_EVENT_ID", "TEAM_ID", "TT"]].reset_index().merge(rb, on="GID", suffixes=("", "_D"))
pairs = pairs[(pairs.TEAM_ID_D != pairs.TEAM_ID) & (pairs.IN_TIME_REAL < pairs.TT) & (pairs.TT <= pairs.OUT_TIME_REAL)]
D = sh.loc[pairs["index"]].copy(); D["DEF_ID"] = pairs.PERSON_ID.values; D["DEF_TEAM"] = pairs.TEAM_ID_D.values
bk = blk.rename(columns={"actionNumber": "GAME_EVENT_ID", "personId": "BLOCKER"})[["GID", "GAME_EVENT_ID", "BLOCKER"]].drop_duplicates(["GID","GAME_EVENT_ID"])
D = D.merge(bk, on=["GID", "GAME_EVENT_ID"], how="left")
D["BLK_BY_ME"] = (D.BLOCKER == D.DEF_ID).astype(int)
D = D[D.SHOT_MADE_FLAG.notna()]

# A. modèle de contre leave-one-big-out
D["pBLK"] = np.nan
for pid in D.DEF_ID.unique():
    tr, te = D.DEF_ID != pid, D.DEF_ID == pid
    m = HistGradientBoostingClassifier(max_iter=200, learning_rate=.05, categorical_features=[3]).fit(D.loc[tr, X], D.loc[tr, "BLK_BY_ME"])
    D.loc[te, "pBLK"] = m.predict_proba(D.loc[te, X])[:, 1]

# B. dissuasion : part de tirs au cercle attendue = habitude de l'équipe qui tire (saison entière)
team_rim = sh.groupby("TEAM_ID").RIM.mean()
D["RIM_EXP"] = D.TEAM_ID.map(team_rim)
# contrôle on/off : mêmes équipes défensives, grand absent
g = D.groupby("DEF_ID")
R = pd.DataFrame({
    "joueur": [names[i] for i in g.size().index],
    "tirs_defendus": g.size().values,
    "contres": g.BLK_BY_ME.sum().values,
    "contres_attendus": g.pBLK.sum().values,
    "pct_cercle_obs": g.RIM.mean().values * 100,
    "pct_cercle_att": g.RIM_EXP.mean().values * 100,
    "pts_evites_100": (-100 * g.apply(lambda d: ((d.SHOT_MADE_FLAG - d.xFG) * np.where(d.IS3, 3, 2)).mean())).values,
    "pts_evites_cercle_100": (-100 * g.apply(lambda d: ((d.SHOT_MADE_FLAG - d.xFG) * 2)[d.RIM == 1].mean())).values,
}, index=g.size().index)
R = R[R.tirs_defendus >= 1500]
R["contres_x_attendu"] = R.contres / R.contres_attendus
R["dissuasion_cercle"] = R.pct_cercle_att - R.pct_cercle_obs   # points de % de tirs au cercle en moins
for c in ["contres_x_attendu", "dissuasion_cercle", "pts_evites_100"]:
    o = R.drop(WEMBY, errors="ignore")[c]; R["z_" + c] = (R[c] - o.mean()) / o.std()
pd.set_option("display.width", 250)
print(R.sort_values("contres_x_attendu", ascending=False).round(2).to_string(index=False))
D.to_csv("data/def_pairs.csv", index=False); R.to_csv("data/defense_players.csv")

w = D[(D.DEF_ID == WEMBY) & (D.BLK_BY_ME == 1)].sort_values("pBLK")
print("\nContres 'impossibles' de Wemby (proba qu'un grand humain le contre) :")
print(w[["GAME_DATE","PLAYER_NAME","ACTION_TYPE","SHOT_DISTANCE","pBLK"]].head(12).round(4).to_string(index=False))
o = D[(D.DEF_ID != WEMBY) & (D.BLK_BY_ME == 1)]
print(f"\nContres à >= 10 pieds : Wemby {(w.SHOT_DISTANCE>=10).mean()*100:.1f}% de ses contres | autres grands {(o.SHOT_DISTANCE>=10).mean()*100:.1f}%")
