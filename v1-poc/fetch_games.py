"""Pour chaque match : les contres (num. d'action -> contreur) et les rotations. Cache par match."""
import os, time, pandas as pd
from nba_api.stats.endpoints import playbyplayv3, gamerotation
import sys
SEASON = sys.argv[1] if len(sys.argv) > 1 else "2025-26"
sh = pd.read_csv(f"data/shots_league_{SEASON}.csv", usecols=["GAME_ID"])
gids = sorted("00" + str(g) for g in sh.GAME_ID.unique())
def get(fn, tries=4):
    for k in range(tries):
        try: return fn()
        except Exception as e:
            print("retry", k, e, flush=True); time.sleep(5 * (k + 1))
    return None
done = 0
for i, gid in enumerate(gids):
    fb, fr = f"data/games/{gid}_blk.csv", f"data/games/{gid}_rot.csv"
    if os.path.exists(fb) and os.path.exists(fr): continue
    p = get(lambda: playbyplayv3.PlayByPlayV3(game_id=gid, timeout=60).get_data_frames()[0])
    if p is not None:
        b = p[p.description.str.contains(" BLOCK ", na=False)][["actionNumber", "personId", "teamId"]]
        b.to_csv(fb, index=False)
    time.sleep(0.6)
    r = get(lambda: gamerotation.GameRotation(game_id=gid, timeout=60).get_data_frames())
    if r is not None:
        pd.concat(r)[["GAME_ID","TEAM_ID","PERSON_ID","IN_TIME_REAL","OUT_TIME_REAL"]].to_csv(fr, index=False)
    time.sleep(0.6)
    done += 1
    if i % 50 == 0: print(f"{i}/{len(gids)}", flush=True)
print("FINI", flush=True)
