"""Test de faisabilité : un modèle 'humain' appris sur les grands joueurs (>= 7'0").
Pour chaque joueur, le modèle est entraîné sur TOUS LES AUTRES (leave-one-player-out),
puis on mesure à quel point ce joueur le surprend.
  1. Choix de tir : densité (position + type d'action) -> surprise = -log p
  2. Réussite : xFG (proba de marquer) -> points au-dessus de l'attendu
"""
import numpy as np, pandas as pd
from sklearn.neighbors import KernelDensity
from sklearn.ensemble import HistGradientBoostingClassifier

s = pd.read_csv("data/shots_bigs_2025-26.csv")
s["T_LEFT"] = s.MINUTES_REMAINING * 60 + s.SECONDS_REMAINING
s["IS3"] = (s.SHOT_TYPE == "3PT Field Goal").astype(int)
s["PTS_VAL"] = np.where(s.IS3 == 1, 3, 2)
# famille d'action, plus robuste que 50 libellés
def fam(a):
    a = a.lower()
    for k in ["dunk", "hook", "tip", "putback", "alley", "fadeaway", "turnaround", "pullup", "step back", "float", "layup", "jump"]:
        if k in a: return k
    return "other"
s["FAM"] = s.ACTION_TYPE.map(fam)
s["FAM_C"] = s.FAM.astype("category").cat.codes
X_COLS = ["LOC_X", "LOC_Y", "SHOT_DISTANCE", "FAM_C", "PERIOD", "T_LEFT", "IS3"]

rows, per_shot = [], []
for pid, me in s.groupby("PLAYER_ID"):
    oth = s[s.PLAYER_ID != pid]
    # 1. densité spatiale (en pieds/10 -> bandwidth ~ 1.5 ft)
    kde = KernelDensity(bandwidth=15).fit(oth[["LOC_X", "LOC_Y"]].values)
    logp = kde.score_samples(me[["LOC_X", "LOC_Y"]].values)
    # proba de la famille d'action
    pf = oth.FAM.value_counts(normalize=True)
    logp_f = np.log(me.FAM.map(pf).fillna(1e-4).values)
    surprise = -(logp + logp_f)
    # 2. xFG
    clf = HistGradientBoostingClassifier(max_iter=200, learning_rate=0.05, categorical_features=[3])
    clf.fit(oth[X_COLS], oth.SHOT_MADE_FLAG)
    xfg = clf.predict_proba(me[X_COLS])[:, 1]
    made = me.SHOT_MADE_FLAG.values
    pts_over = (made - xfg) * me.PTS_VAL.values
    # surprise du résultat : -log p(résultat observé)
    out_surprise = -np.log(np.where(made == 1, xfg, 1 - xfg).clip(1e-6))
    rows.append(dict(joueur=me.PLAYER_NAME.iloc[0], tirs=len(me),
                     surprise_choix=surprise.mean(), part_3pts=me.IS3.mean(),
                     fg=made.mean(), xfg=xfg.mean(),
                     pts_sur_attendu_100tirs=100 * pts_over.mean()))
    t = me.copy(); t["xfg"] = xfg; t["surprise_choix"] = surprise; t["surprise_resultat"] = out_surprise
    per_shot.append(t)

r = pd.DataFrame(rows)
# score z : écart à la population des grands
for c in ["surprise_choix", "pts_sur_attendu_100tirs"]:
    r["z_" + c] = (r[c] - r[c].mean()) / r[c].std()
r = r.sort_values("surprise_choix", ascending=False)
pd.set_option("display.width", 200)
print(r.round(3).to_string(index=False))
ps = pd.concat(per_shot); ps.to_csv("data/shots_bigs_scored.csv", index=False)
r.to_csv("data/offense_players.csv", index=False)

w = ps[ps.PLAYER_NAME == "Victor Wembanyama"].copy()
w["anomalie"] = w.surprise_choix + w.surprise_resultat * w.SHOT_MADE_FLAG
print("\nTop 10 tirs les plus 'non humains' de Wemby (choix rare ET réussi malgré une faible xFG) :")
print(w.sort_values("anomalie", ascending=False)[["GAME_DATE","VTM","HTM","PERIOD","ACTION_TYPE","SHOT_DISTANCE","xfg","SHOT_MADE_FLAG","anomalie"]].head(10).round(3).to_string(index=False))
