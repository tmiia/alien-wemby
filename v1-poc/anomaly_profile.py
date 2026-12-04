"""Défense + profil complet. Pour chaque grand : distance de Mahalanobis
à la population des AUTRES grands (covariance Ledoit-Wolf, leave-one-out)."""
import numpy as np, pandas as pd
from sklearn.covariance import LedoitWolf
bigs = pd.read_csv("data/bigs_2025-26.csv")[["PLAYER_ID","PLAYER_NAME"]]
base = pd.read_csv("data/base.csv"); hus = pd.read_csv("data/hustle.csv"); rim = pd.read_csv("data/rim_def.csv")
rim = rim.rename(columns={"CLOSE_DEF_PERSON_ID":"PLAYER_ID"})
d = (bigs.merge(base[["PLAYER_ID","MIN","BLK","STL","FG3A","FG3M","FGA"]], on="PLAYER_ID")
         .merge(hus[["PLAYER_ID","CONTESTED_SHOTS_2PT","CONTESTED_SHOTS_3PT"]], on="PLAYER_ID")
         .merge(rim[["PLAYER_ID","FGA_LT_06","LT_06_PCT","PLUSMINUS"]], on="PLAYER_ID"))
d = d[d.MIN >= 800].copy()
p36 = lambda c: 36 * d[c] / d.MIN
F = pd.DataFrame({
  "contres_36": p36("BLK"),
  "contests2_36": p36("CONTESTED_SHOTS_2PT"),
  "contests3_36": p36("CONTESTED_SHOTS_3PT"),
  "interceptions_36": p36("STL"),
  "tirs_cercle_subis_36": p36("FGA_LT_06"),
  "ecart_fg_cercle": d.PLUSMINUS * 100,   # négatif = l'adversaire tire moins bien que d'habitude
  "tirs3_36": p36("FG3A"),
}, index=d.index)
F.insert(0, "joueur", d.PLAYER_NAME.values)
DEF = ["contres_36","contests2_36","contests3_36","interceptions_36","tirs_cercle_subis_36","ecart_fg_cercle"]
ALL = DEF + ["tirs3_36"]
def maha(cols):
    Z = (F[cols] - F[cols].mean()) / F[cols].std()
    out = []
    for i in Z.index:
        oth = Z.drop(i); lw = LedoitWolf().fit(oth.values)
        out.append(np.sqrt(lw.mahalanobis((Z.loc[i].values - oth.values.mean(0))[None])[0]))
    return np.array(out)
F["anomalie_def"] = maha(DEF); F["anomalie_totale"] = maha(ALL)
F["rang_def"] = F.anomalie_def.rank(ascending=False).astype(int)
F["rang_total"] = F.anomalie_totale.rank(ascending=False).astype(int)
pd.set_option("display.width", 220)
print(F.sort_values("anomalie_totale", ascending=False).round(2).to_string(index=False))
z = (F[ALL] - F[ALL].drop(F[F.joueur=="Victor Wembanyama"].index).mean()) / F[ALL].std()
print("\nWemby, écart à la moyenne des grands (en écarts-types) :")
print(z[F.joueur=="Victor Wembanyama"].round(2).T.to_string(header=False))
F.to_csv("data/profile_anomaly.csv", index=False)
