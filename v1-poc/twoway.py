"""Le vrai signal alien : dominer des DEUX côtés le même soir.
Pour chaque match de chaque grand (>= 7'0", >= 20 min) sur 2025-26 et 2026-27 :
  ATTAQUE  = points marqués + points au-dessus de l'attendu (xFG) sur ses tirs
  DÉFENSE  = contres au-dessus de l'attendu + points évités aux adversaires (vs xFG) quand il est sur le terrain
Puis un modèle (mélange de gaussiennes) apprend la distribution conjointe chez les AUTRES grands
et estime P(un grand 'humain' fait au moins aussi bien des deux côtés)."""
import glob, os, numpy as np, pandas as pd
from sklearn.ensemble import HistGradientBoostingClassifier
from sklearn.model_selection import GroupKFold
from sklearn.mixture import GaussianMixture
WEMBY = 1641705; SEASONS = ["2025-26", "2026-27"]
bigs = pd.read_csv("data/bigs_2025-26.csv")[["PLAYER_ID", "PLAYER_NAME"]]; names = dict(zip(bigs.PLAYER_ID, bigs.PLAYER_NAME))
def fam(a):
    a = a.lower()
    for k in ["dunk","hook","tip","putback","alley","fadeaway","turnaround","pullup","step back","float","layup","jump"]:
        if k in a: return k
    return "other"
FAMS = ["dunk","hook","tip","putback","alley","fadeaway","turnaround","pullup","step back","float","layup","jump","other"]
X = ["LOC_X", "LOC_Y", "SHOT_DISTANCE", "FAM_C", "IS3", "PERIOD"]
sh = []
for S in SEASONS:
    d = pd.read_csv(f"data/shots_league_{S}.csv"); d["SEASON"] = S; sh.append(d)
sh = pd.concat(ignore_index=True, objs=sh)
sh["GID"] = sh.GAME_ID.astype(str).str.zfill(10)
p, rem = sh.PERIOD, sh.MINUTES_REMAINING * 60 + sh.SECONDS_REMAINING
sh["TT"] = np.where(p <= 4, (p - 1) * 7200 + (720 - rem) * 10, 28800 + (p - 5) * 3000 + (300 - rem) * 10)
sh["FAM_C"] = sh.ACTION_TYPE.map(fam).map({f: i for i, f in enumerate(FAMS)})
sh["IS3"] = (sh.SHOT_TYPE == "3PT Field Goal").astype(int); sh["VAL"] = 2 + sh.IS3
# xFG ligue : hors échantillon (validation croisée par matchs, les deux saisons)
sh["xFG"] = 0.0
for tr, te in GroupKFold(5).split(sh, groups=sh.GID):
    m = HistGradientBoostingClassifier(max_iter=250, learning_rate=.05, categorical_features=[3]).fit(sh.iloc[tr][X], sh.iloc[tr].SHOT_MADE_FLAG)
    sh.iloc[te, sh.columns.get_loc("xFG")] = m.predict_proba(sh.iloc[te][X])[:, 1]
sh["PTS_OE"] = (sh.SHOT_MADE_FLAG - sh.xFG) * sh.VAL
# matchs dont on a rotations + contres
rot = pd.concat([pd.read_csv(f) for f in glob.glob("data/games/*_rot.csv")])
blk = pd.concat([pd.read_csv(f).assign(GID=os.path.basename(f)[:10]) for f in glob.glob("data/games/*_blk.csv")])
rot["GID"] = rot.GAME_ID.astype(str).str.zfill(10)
games = set(rot.GID) & set(blk.GID)
S2 = sh[sh.GID.isin(games)]
print("matchs:", S2.GID.nunique(), {s: S2[S2.SEASON == s].GID.nunique() for s in SEASONS})
rb = rot[rot.PERSON_ID.isin(names)]
pairs = S2[["GID", "TEAM_ID", "TT"]].reset_index().merge(rb[["GID","TEAM_ID","PERSON_ID","IN_TIME_REAL","OUT_TIME_REAL"]], on="GID", suffixes=("", "_D"))
pairs = pairs[(pairs.TEAM_ID_D != pairs.TEAM_ID) & (pairs.IN_TIME_REAL < pairs.TT) & (pairs.TT <= pairs.OUT_TIME_REAL)]
D = S2.loc[pairs["index"]].copy(); D["DEF_ID"] = pairs.PERSON_ID.values
bk = blk.rename(columns={"actionNumber": "GAME_EVENT_ID", "personId": "BLOCKER"})[["GID","GAME_EVENT_ID","BLOCKER"]].drop_duplicates(["GID","GAME_EVENT_ID"])
D = D.merge(bk, on=["GID", "GAME_EVENT_ID"], how="left"); D["BLK_ME"] = (D.BLOCKER == D.DEF_ID).astype(int)
D["pBLK"] = np.nan
for pid in D.DEF_ID.unique():   # modèle de contre leave-one-big-out
    tr, te = D.DEF_ID != pid, D.DEF_ID == pid
    m = HistGradientBoostingClassifier(max_iter=200, learning_rate=.05, categorical_features=[3]).fit(D.loc[tr, X], D.loc[tr, "BLK_ME"])
    D.loc[te, "pBLK"] = m.predict_proba(D.loc[te, X])[:, 1]
D.to_csv("data/def_pairs_2seasons.csv", index=False)
dg = D.groupby(["DEF_ID", "GID"]).agg(blk=("BLK_ME", "sum"), blk_att=("pBLK", "sum"), pts_evites=("PTS_OE", lambda x: -x.sum()), tirs_def=("PTS_OE", "size")).reset_index()
dg["blk_oe"] = dg.blk - dg.blk_att
og = sh[sh.PLAYER_ID.isin(names)].groupby(["PLAYER_ID", "GID"]).PTS_OE.sum().rename("tir_oe").reset_index()
gl = pd.concat([pd.read_csv(f"data/gamelogs_{s}.csv").assign(SEASON=s) for s in SEASONS])
gl = gl[gl.PLAYER_ID.isin(names) & (gl.MIN >= 20)].copy(); gl["GID"] = gl.GAME_ID.astype(str).str.zfill(10)
G = (gl[["SEASON","PLAYER_ID","PLAYER_NAME","GID","GAME_DATE","MATCHUP","MIN","PTS","REB","AST","BLK","STL","PLUS_MINUS"]]
     .merge(og, on=["PLAYER_ID","GID"], how="left").merge(dg.rename(columns={"DEF_ID": "PLAYER_ID"}), on=["PLAYER_ID","GID"]))
G["tir_oe"] = G.tir_oe.fillna(0)
z = lambda c: (G[c] - G.loc[G.PLAYER_ID != WEMBY, c].mean()) / G.loc[G.PLAYER_ID != WEMBY, c].std()
G["ATT"] = (z("PTS") + z("tir_oe")) / 2
G["DEF"] = (z("blk_oe") + z("pts_evites")) / 2
# modèle 'humain' de la distribution conjointe (les autres grands uniquement)
H = G[G.PLAYER_ID != WEMBY][["ATT", "DEF"]].values
gmm = GaussianMixture(n_components=4, covariance_type="full", random_state=0).fit(H)
sim = gmm.sample(2_000_000)[0]
def p_joint(a, d):  # P(ATT >= a et DEF >= d) pour un grand humain
    return ((sim[:, 0] >= a) & (sim[:, 1] >= d)).mean()
G["p_humain"] = [p_joint(a, d) for a, d in zip(G.ATT, G.DEF)]
G["emp_humain"] = [((H[:, 0] >= a) & (H[:, 1] >= d)).mean() for a, d in zip(G.ATT, G.DEF)]
G["rarete"] = -np.log10(G.p_humain.clip(1 / len(sim)))
G.to_csv("data/twoway_games.csv", index=False)
print("corrélation ATT/DEF chez les autres grands :", round(np.corrcoef(H.T)[0, 1], 3), "| matchs de grands:", len(H))
pd.set_option("display.width", 250)
cols = ["SEASON","GAME_DATE","PLAYER_NAME","MATCHUP","PTS","REB","BLK","blk_oe","pts_evites","ATT","DEF","p_humain","emp_humain","rarete"]
print("\nLes 15 matchs deux-sens les plus improbables (tous grands confondus) :")
print(G.sort_values("rarete", ascending=False)[cols].head(15).round(3).to_string(index=False))
t = G.groupby("PLAYER_NAME").agg(matchs=("GID","size"), rares_1sur100=("p_humain", lambda p: (p < .01).sum()), rares_1sur1000=("p_humain", lambda p: (p < .001).sum()))
t["part_1sur100"] = t.rares_1sur100 / t.matchs
print("\nMatchs 'improbables pour un humain' par joueur :")
print(t.sort_values("rares_1sur100", ascending=False).head(10).round(3).to_string())
w = G[G.PLAYER_ID == WEMBY].groupby("SEASON").agg(matchs=("GID","size"), ATT=("ATT","mean"), DEF=("DEF","mean"), rares_1sur100=("p_humain", lambda p: (p < .01).sum()))
print("\nWemby par saison :"); print(w.round(3).to_string())
