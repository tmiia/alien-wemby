import numpy as np, pandas as pd, matplotlib
matplotlib.use("Agg"); import matplotlib.pyplot as plt
from matplotlib.patches import Circle, Rectangle, Arc
ps = pd.read_csv("data/shots_bigs_scored.csv")
w = ps[ps.PLAYER_NAME == "Victor Wembanyama"].copy()
w["anomalie"] = w.surprise_choix + w.surprise_resultat * w.SHOT_MADE_FLAG
G = "#39ff7a"; BG = "#020805"
fig, ax = plt.subplots(figsize=(8, 7.5), facecolor=BG); ax.set_facecolor(BG)
lw = dict(color=G, lw=1.2, alpha=.55, fill=False)
for p in [Circle((0,0),7.5,**lw), Rectangle((-30,-7.5),60,-1,**lw), Rectangle((-80,-47.5),160,190,**lw),
          Rectangle((-60,-47.5),120,190,**lw), Arc((0,142.5),120,120,theta1=0,theta2=180,**lw),
          Arc((0,0),80,80,theta1=0,theta2=180,**lw), Arc((0,0),475,475,theta1=22,theta2=158,**lw),
          Rectangle((-250,-47.5),500,470,**lw)]: ax.add_patch(p)
ax.plot([-220,-220],[-47.5,92.5],color=G,lw=1.2,alpha=.55); ax.plot([220,220],[-47.5,92.5],color=G,lw=1.2,alpha=.55)
for r in range(60, 420, 60): ax.add_patch(Circle((0,0), r, color=G, fill=False, lw=.4, alpha=.12))
a = w.anomalie; q = (a - a.quantile(.05)) / (a.quantile(.99) - a.quantile(.05)); q = q.clip(0, 1)
ax.scatter(w.LOC_X, w.LOC_Y, s=6 + 120*q**3, c=G, alpha=(.08 + .9*q**2).values, edgecolors="none")
top = w.nlargest(12, "anomalie")
ax.scatter(top.LOC_X, top.LOC_Y, s=260, facecolors="none", edgecolors=G, lw=1)
ax.text(-245, 405, "ZONE 51 // TRACKER  —  TEST 01", color=G, family="monospace", fontsize=11)
ax.text(-245, 388, "1 080 tirs de W. comparés au modèle 'humain' (30 joueurs >= 2,13 m)", color=G, family="monospace", fontsize=7.5, alpha=.7)
ax.text(-245, 374, "taille + luminosité = degré d'anomalie   ◯ = 12 signaux les plus forts", color=G, family="monospace", fontsize=7.5, alpha=.7)
ax.set_xlim(-255, 255); ax.set_ylim(-55, 420); ax.set_aspect("equal"); ax.axis("off")
plt.savefig("zone51_tracker_test01.png", dpi=160, bbox_inches="tight", facecolor=BG)
print("ok")
