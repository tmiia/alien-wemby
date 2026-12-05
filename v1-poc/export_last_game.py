"""Exporte les actions de Wemby sur son dernier match (tirs + contres, avec leur position sur le terrain)
vers ../v2/src/data/last-game.json, pour le tracker de la v2.

Coordonnées : celles de la NBA (LOC_X / LOC_Y), en dixièmes de pied, le cercle en (0, 0).
"""
import json, os
import pandas as pd

WEMBY = 1641705
SEASON = "2026-27"
OUT = os.path.join("..", "v2", "src", "data", "last-game.json")

sh = pd.read_csv(f"data/shots_league_{SEASON}.csv")
w = sh[sh.PLAYER_ID == WEMBY]
day = w.GAME_DATE.max()
g = w[w.GAME_DATE == day].copy()
gid = str(g.GAME_ID.iloc[0]).zfill(10)

# temps écoulé depuis le début du match (s) : 4 quarts-temps de 12 min, prolongations de 5 min
def elapsed(period, minutes, seconds):
    left = minutes * 60 + seconds
    return (period - 1) * 720 + (720 - left) if period <= 4 else 2880 + (period - 5) * 300 + (300 - left)

def short(action):
    a = action.lower().replace(" shot", "").replace(" jump", "")
    return a.strip().upper()

actions = []
for r in g.itertuples():
    actions.append({
        "kind": "shot",
        "id": int(r.GAME_EVENT_ID),
        "t": elapsed(r.PERIOD, r.MINUTES_REMAINING, r.SECONDS_REMAINING),
        "period": int(r.PERIOD),
        "clock": f"{r.MINUTES_REMAINING}:{r.SECONDS_REMAINING:02d}",
        "x": int(r.LOC_X), "y": int(r.LOC_Y),
        "made": bool(r.SHOT_MADE_FLAG),
        "three": r.SHOT_TYPE.startswith("3"),
        "dist": int(r.SHOT_DISTANCE),
        "label": short(r.ACTION_TYPE),
    })

# contres : la position vient des tirs adverses contrés (cartes du v1), l'ordre du numéro d'action
blk = pd.read_csv(f"data/games/{gid}_blk.csv")
blk = blk[blk.personId == WEMBY].sort_values("actionNumber")
with open("alien/data.js", encoding="utf-8") as f:
    cards = json.loads(f.read().split("=", 1)[1].rstrip().rstrip(";"))["cards"]
card = next(c for c in cards if c["d"] == pd.to_datetime(str(day)).strftime("%Y-%m-%d"))
shots_by_id = sorted(actions, key=lambda a: a["id"])
for (x, y), number in zip(card["marks_blk"], blk.actionNumber):
    # le temps d'un contre : celui du tir de Wemby le plus proche dans l'ordre des actions
    near = min(shots_by_id, key=lambda a: abs(a["id"] - number))
    actions.append({"kind": "block", "id": int(number), "t": near["t"], "period": near["period"], "clock": near["clock"],
                    "x": int(x), "y": int(y), "made": True, "three": False, "dist": round((x * x + y * y) ** 0.5 / 10), "label": "BLOCK"})

actions.sort(key=lambda a: (a["id"]))
game = {
    "date": card["d"], "opponent": card["opp"], "home": card["home"], "result": card["wl"],
    "score": [card["sas"], card["op"]], "pts": card["pts"], "reb": card["reb"], "ast": card["ast"], "blk": card["blk"],
    "fgm": card["fgm"], "fga": card["fga"], "min": card["min"], "pHuman": card["p"],
    "actions": actions,
}
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w", encoding="utf-8", newline="\n") as f:
    json.dump(game, f, ensure_ascii=False, indent=1)
print(OUT, len(actions), "actions", card["d"], card["opp"])
