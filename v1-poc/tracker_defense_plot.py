"""Tracker défense : (fond) carte de dissuasion = densité des tirs adverses avec Wemby sur le terrain
divisée par celle avec les autres grands ; (signaux) ses contres, taille = improbabilité pour un humain."""
import numpy as np, pandas as pd, matplotlib
matplotlib.use("Agg"); import matplotlib.pyplot as plt
from matplotlib.patches import Circle, Rectangle, Arc
from scipy.ndimage import gaussian_filter
WEMBY = 1641705; G = "#39ff7a"; RED = "#ff3b3b"; BG = "#020805"
D = pd.read_csv("data/def_pairs.csv")
D = D[D.LOC_Y < 300]
w, o = D[D.DEF_ID == WEMBY], D[D.DEF_ID != WEMBY]
bx, by = np.arange(-250, 255, 10), np.arange(-50, 305, 10)
hw = gaussian_filter(np.histogram2d(w.LOC_X, w.LOC_Y, [bx, by])[0], 1.6); hw /= hw.sum()
ho = gaussian_filter(np.histogram2d(o.LOC_X, o.LOC_Y, [bx, by])[0], 1.6); ho /= ho.sum()
ratio = np.log2((hw + 1e-5) / (ho + 1e-5)); ratio[ho < np.quantile(ho, .80)] = 0  # zones trop peu fréquentées = bruit
fig, ax = plt.subplots(figsize=(8, 5.6), facecolor=BG); ax.set_facecolor(BG)
cx, cy = (bx[:-1] + bx[1:]) / 2, (by[:-1] + by[1:]) / 2
ax.contour(cx, cy, ratio.T, levels=[-0.6, -0.4, -0.2], colors=[RED], linewidths=[1.4, 1, .6], alpha=.8)
ax.contourf(cx, cy, ratio.T, levels=[-5, -0.4], colors=[RED], alpha=.12)
lw = dict(color=G, lw=1.1, alpha=.5, fill=False)
for p in [Circle((0,0),7.5,**lw), Rectangle((-80,-47.5),160,190,**lw), Rectangle((-60,-47.5),120,190,**lw),
          Arc((0,142.5),120,120,theta1=0,theta2=180,**lw), Arc((0,0),80,80,theta1=0,theta2=180,**lw),
          Arc((0,0),475,475,theta1=22,theta2=158,**lw)]: ax.add_patch(p)
for x in (-220, 220): ax.plot([x, x], [-47.5, 92.5], color=G, lw=1.1, alpha=.5)
ax.plot([-30, 30], [-7.5, -7.5], color=G, lw=1.5)
for r in range(50, 320, 50): ax.add_patch(Circle((0,0), r, color=G, fill=False, lw=.4, alpha=.12))
b = w[w.BLK_BY_ME == 1]; q = (1 - b.pBLK / b.pBLK.quantile(.9)).clip(0, 1)
ax.scatter(b.LOC_X, b.LOC_Y, s=10 + 160 * q**2, c=G, alpha=(.25 + .75 * q).values, edgecolors="none")
top = b.nsmallest(10, "pBLK"); ax.scatter(top.LOC_X, top.LOC_Y, s=300, facecolors="none", edgecolors=G, lw=1)
ax.text(-245, 290, "ZONE 51 // PÉRIMÈTRE  —  TEST 02", color=G, family="monospace", fontsize=11)
ax.text(-245, 274, f"{len(b)} neutralisations de W.  •  taille = improbabilité pour un grand 'humain'", color=G, family="monospace", fontsize=7.5, alpha=.75)
ax.text(-245, 261, "zone rouge = les adversaires y tirent moins qu'face aux autres grands", color=RED, family="monospace", fontsize=7.5, alpha=.85)
ax.set_xlim(-255, 255); ax.set_ylim(-55, 300); ax.set_aspect("equal"); ax.axis("off")
plt.savefig("zone51_tracker_test02_defense.png", dpi=160, bbox_inches="tight", facecolor=BG); print("ok")
