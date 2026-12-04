import numpy as np, pandas as pd, matplotlib
matplotlib.use("Agg"); import matplotlib.pyplot as plt
from sklearn.mixture import GaussianMixture
WEMBY = 1641705; G_ = "#39ff7a"; DIM = "#1f6b3c"; RED = "#ff3b3b"; BG = "#020805"; MONO = dict(family="monospace")
G = pd.read_csv("data/twoway_games.csv"); G["GAME_DATE"] = pd.to_datetime(G.GAME_DATE)
H = G[G.PLAYER_ID != WEMBY]; W = G[G.PLAYER_ID == WEMBY]
gmm = GaussianMixture(4, covariance_type="full", random_state=0).fit(H[["ATT", "DEF"]].values)

# 1. carte des humains
fig, ax = plt.subplots(figsize=(8, 7), facecolor=BG); ax.set_facecolor(BG)
xx, yy = np.meshgrid(np.linspace(-2.5, 4.5, 300), np.linspace(-2.5, 4.5, 300))
ll = gmm.score_samples(np.c_[xx.ravel(), yy.ravel()]).reshape(xx.shape)
ax.contour(xx, yy, ll, levels=np.quantile(gmm.score_samples(H[["ATT","DEF"]].values), [.001, .01, .1, .5]), colors=G_, linewidths=[.5,.7,.9,1.1], alpha=.35)
ax.scatter(H.ATT, H.DEF, s=5, c=DIM, alpha=.6, edgecolors="none")
for s, a, mk in [("2025-26", .55, "o"), ("2026-27", 1, "o")]:
    w = W[W.SEASON == s]; ax.scatter(w.ATT, w.DEF, s=18 + 10 * w.rarete, c=G_, alpha=a, edgecolors="none")
for _, r in W.nlargest(5, "rarete").iterrows():
    ax.scatter(r.ATT, r.DEF, s=380, facecolors="none", edgecolors=G_, lw=1)
    ax.text(r.ATT + .14, r.DEF + .1, f"{r.GAME_DATE:%d.%m.%y} {r.MATCHUP[-3:]}  {r.PTS:.0f}pts {r.BLK:.0f}blk", color=G_, fontsize=7, **MONO)
for ref in ["Rudy Gobert", "Joel Embiid"]:
    r = H[H.PLAYER_NAME == ref][["ATT","DEF"]].mean()
    ax.scatter(*r, marker="+", s=120, c=RED); ax.text(r.ATT + .1, r.DEF - .25, ref.split()[1].upper() + " (moy.)", color=RED, fontsize=7, **MONO)
ax.axhline(0, color=G_, lw=.4, alpha=.25); ax.axvline(0, color=G_, lw=.4, alpha=.25)
ax.set_xlim(-2.5, 4.5); ax.set_ylim(-2.5, 4.5)
ax.set_xlabel("ATTAQUE  →", color=G_, **MONO); ax.set_ylabel("DÉFENSE  →", color=G_, **MONO)
ax.tick_params(colors=DIM); [s.set_color(DIM) for s in ax.spines.values()]
ax.set_title("ZONE 51 // CARTE DES HUMAINS — TEST 03", color=G_, loc="left", fontsize=11, **MONO)
ax.text(-2.4, 4.2, f"{len(H)} matchs de 30 grands (vert sombre) • lignes = zone 'humaine' apprise par le modèle\n{len(W)} matchs de W. (vert vif, taille = rareté) • 2025-26 → 2026-27", color=G_, fontsize=7, alpha=.75, va="top", **MONO)
plt.savefig("zone51_test03_carte_humains.png", dpi=160, bbox_inches="tight", facecolor=BG); plt.close()

# 2. sismographe
W = W.sort_values("GAME_DATE").reset_index(drop=True)
fig, ax = plt.subplots(figsize=(11, 3.4), facecolor=BG); ax.set_facecolor(BG)
x = np.arange(len(W)); ax.vlines(x, 0, W.rarete, color=G_, lw=2, alpha=.85)
ax.scatter(x, W.rarete, s=10, c=G_)
for lvl, lab in [(2, "1 / 100"), (3, "1 / 1 000"), (6, "1 / 1 000 000")]:
    ax.axhline(lvl, color=RED if lvl == 3 else G_, lw=.5, ls="--", alpha=.5); ax.text(len(W) - .5, lvl + .08, lab, color=G_, fontsize=7, ha="right", **MONO)
cut = (W.SEASON == "2026-27").idxmax(); ax.axvline(cut - .5, color=G_, lw=.8, alpha=.5)
ax.text(1, 6.6, "2025-26", color=G_, fontsize=8, **MONO); ax.text(cut + .5, 6.6, "2026-27 →", color=G_, fontsize=8, **MONO)
ax.set_ylim(0, 7.2); ax.set_xlim(-1, len(W)); ax.set_xticks([]); ax.tick_params(colors=DIM); [s.set_color(DIM) for s in ax.spines.values()]
ax.set_ylabel("rareté (–log10 p)", color=G_, fontsize=8, **MONO)
ax.set_title("ZONE 51 // SISMOGRAPHE — chaque barre = 1 match de W., hauteur = improbabilité pour un grand humain", color=G_, loc="left", fontsize=9, **MONO)
plt.savefig("zone51_test03_sismographe.png", dpi=160, bbox_inches="tight", facecolor=BG); print("ok")
