"""Attribue à chaque carte le cliché qui raconte le mieux son match.
Entrées : la lecture IA des photos (sources/match/lecture_ia.json, voir read_photos.py), les cartes (alien/data.js),
les boxscores des Spurs (data/gamelogs_*.csv) pour situer Wemby par rapport à ses coéquipiers.
Chaque couple (carte, cliché) reçoit un score dont chaque terme est une raison lisible ; l'attribution globale
(algorithme hongrois, chaque cliché utilisable plusieurs fois mais de moins en moins) évite qu'une seule photo prenne tout.
Sortie : alien/img/photos.js (window.PHOTOS)."""
import json, numpy as np, pandas as pd
from scipy.optimize import linear_sum_assignment

lect = {k: v for k, v in json.load(open("sources/match/lecture_ia.json", encoding="utf-8")).items() if not k.startswith("_")}
s = open("alien/data.js", encoding="utf-8").read(); D = json.loads(s[s.index("{"):s.rindex("}") + 1])
cards = D["cards"]
gl = pd.concat([pd.read_csv(f"data/gamelogs_{y}.csv") for y in ["2025-26", "2026-27"]])
gl = gl[gl.TEAM_ABBREVIATION == "SAS"].copy(); gl["d"] = gl.GAME_DATE.str[:10]
WEMBY = "Victor Wembanyama"

def context(c):
    g = gl[gl.d == c["d"]]; mates = g[g.PLAYER_NAME != WEMBY].sort_values("PTS", ascending=False)
    top = mates.iloc[0] if len(mates) else None
    return dict(share=c["pts"] / max(1, c["sas"]), margin=c["sas"] - c["op"], win=c["wl"] == "W",
                n20=int((mates.PTS >= 20).sum()), top=(top.PLAYER_NAME.split()[-1].upper(), int(top.PTS)) if top is not None else None)

CELEB = {"rage", "joie", "domination"}
def score(c, x, p):
    """renvoie (score, [(poids, raison), ...])"""
    R = []
    if p["adversaire"] and p["adversaire"] == c["opp"]:
        R.append((4.0 * p["adversaire_confiance"], f"adversaire reconnu sur le cliché : {c['opp']}"))
    if p["pose"] and p["pose"] == c["pose"]:
        R.append((2.0, f"geste conforme au mode {c['pose'].upper()}"))
    elif p["action"] == "poste" and c["pose"] in ("tir", "dunk"):
        R.append((0.8, "jeu au-dessus du contact, cohérent avec l'attaque du soir"))
    elif p["pose"] is None:
        R.append((0.6, ""))
    if p["emotion"] in CELEB:
        R.append((0.8, f"célébration cohérente avec la victoire {c['sas']}-{c['op']}") if x["win"]
                 else (-4.0, "célébration incompatible avec une défaite"))
    elif p["emotion"] == "recueillement":
        R.append((3.5, f"défaite {c['sas']}-{c['op']} : cliché de recueillement") if not x["win"]
                 else (-2.0, "recueillement incompatible avec une victoire"))
    elif not x["win"]:
        R.append((-.3, ""))
    if p["collectif"] > .5:
        team = float(np.clip((.3 - x["share"]) / .1, -1.5, 1)) + .3 * min(2, x["n20"]) - (1. if x["margin"] > 14 else 0.)
        why = f"victoire collective : {x['top'][0]} {x['top'][1]} pts" if x["top"] and team > 0 else "le sujet a tout porté seul"
        R.append((p["collectif"] * 1.6 * team, why))
        if x["win"] and 0 < x["margin"] <= 6: R.append((1.5 * p["collectif"], f"victoire arrachée de {x['margin']} points"))
    elif p["emotion"] in CELEB and x["win"]:
        solo = float(np.clip((x["share"] - .3) / .1, -1, 1.5))
        R.append((1.4 * solo, f"{round(100 * x['share'])} % des points de l'équipe" if solo > 0 else ""))
    if p["emotion"] == "domination" and x["win"] and x["margin"] >= 15:
        R.append((1.2, f"écart de {x['margin']} points"))
    t = .3 + .7 * (c["tier"] - 1) / 4
    R.append((-2.2 * abs(p["intensite"] - t), "intensité du cliché à la hauteur de la classe" if abs(p["intensite"] - t) < .12 else ""))
    if p["contexte"] == "echauffement" and c["tier"] >= 3:
        R.append((-1.5, "geste d'échauffement, trop banal pour cette classe"))
    return sum(w for w, _ in R), R

names = sorted(lect)
S = np.zeros((len(cards), len(names))); RS = {}
for i, c in enumerate(cards):
    x = context(c)
    for j, n in enumerate(names):
        S[i, j], RS[i, j] = score(c, x, lect[n])
# attribution : chaque cliché dupliqué en CAP exemplaires, chaque réutilisation coûte un peu plus
CAP = 16
cost = np.concatenate([-S + .18 * k for k in range(CAP)], axis=1)
rows, cols = linear_sum_assignment(cost)
out = {}
for i, col in zip(rows, cols):
    j = col % len(names); c = cards[i]
    pr = np.exp((S[i] - S[i].max()) / 1.2); pr /= pr.sum()          # certitude de l'agent
    why = [r for w, r in sorted(RS[i, j], key=lambda t: -t[0]) if r and w > .3][:3]
    out[c["no"]] = dict(ph=names[j], cert=round(float(pr[j]) * 100), why=why)
use = pd.Series([v["ph"] for v in out.values()]).value_counts()
print(use.to_string())
for c in cards:
    if c["tier"] >= 4 or c["wl"] == "L" and c["no"] % 4 == 0:
        o = out[c["no"]]; print(c["d"], c["opp"], c["wl"], "T" + str(c["tier"]), c["pose"], "->", o["ph"], o["cert"], o["why"])
P = dict(img={n: n + ".png" for n in names}, lect={n: lect[n]["lecture"] for n in names}, cards=out)
open("alien/img/photos.js", "w", encoding="utf-8").write("window.PHOTOS=" + json.dumps(P, ensure_ascii=False) + ";")
