"""Exporte les données du projet ALIEN vers alien/data.js (window.DATA)."""
import json, numpy as np, pandas as pd
from scipy.ndimage import gaussian_filter
WEMBY = 1641705
G = pd.read_csv("data/twoway_games.csv", dtype={"GID": str}); G["GID"] = G.GID.str.zfill(10); G["GAME_DATE"] = pd.to_datetime(G.GAME_DATE)
bio = pd.read_csv("data/bio_2025-26.csv")
H, W = G[G.PLAYER_ID != WEMBY], G[G.PLAYER_ID == WEMBY].sort_values("GAME_DATE")

# cohorte des géants : probabilité humaine médiane par joueur
coh = (G.groupby(["PLAYER_ID", "PLAYER_NAME"]).agg(n=("GID", "size"), p_med=("p_humain", "median"),
       rares=("p_humain", lambda p: int((p < .01).sum())), att=("ATT", "mean"), dfn=("DEF", "mean")).reset_index())
coh = coh[coh.n >= 15].sort_values("p_med", ascending=False)
cohort = [dict(name=r.PLAYER_NAME, n=int(r.n), p=float(r.p_med), rares=r.rares, att=round(r.att, 2), dfn=round(r.dfn, 2),
               w=bool(r.PLAYER_ID == WEMBY)) for r in coh.itertuples()]
others = sorted(set(bio.PLAYER_NAME) - set(coh.PLAYER_NAME))

def opp(m): return m.split(" ")[-1]
games = [dict(d=r.GAME_DATE.strftime("%Y-%m-%d"), s=r.SEASON, opp=opp(r.MATCHUP), home="vs." in r.MATCHUP,
              pts=int(r.PTS), reb=int(r.REB), ast=int(r.AST), blk=int(r.BLK), stl=int(r.STL), min=round(float(r.MIN)),
              att=round(r.ATT, 2), dfn=round(r.DEF, 2), p=float(r.p_humain), r=round(float(r.rarete), 2), gid=r.GID)
         for r in W.itertuples()]
human = np.round(H[["ATT", "DEF"]].values, 2).tolist()

# tracker saison : tirs (anomalie 2025-26) + contres (2 saisons)
ps = pd.read_csv("data/shots_bigs_scored.csv"); ws = ps[ps.PLAYER_ID == WEMBY].copy()
ws["a"] = ws.surprise_choix + ws.surprise_resultat * ws.SHOT_MADE_FLAG
ws["a"] = ((ws.a - ws.a.quantile(.05)) / (ws.a.quantile(.99) - ws.a.quantile(.05))).clip(0, 1)
shots = ws[["LOC_X", "LOC_Y", "SHOT_MADE_FLAG", "a"]].round(2).values.tolist()
D = pd.read_csv("data/def_pairs_2seasons.csv", usecols=["DEF_ID", "GID", "LOC_X", "LOC_Y", "SHOT_MADE_FLAG", "BLK_ME", "pBLK", "IS3"])
D["GID"] = D.GID.astype(str).str.zfill(10)
wb = D[(D.DEF_ID == WEMBY) & (D.BLK_ME == 1)]
blocks = wb[["LOC_X", "LOC_Y", "pBLK"]].round(4).values.tolist()

# cartes : les 83 matchs, rangés par classe ; la donnée devient des "boules" (lava-lamp)
from sklearn.cluster import KMeans
tg = pd.read_csv("data/team_gamelogs.csv"); tg["GID"] = tg.GAME_ID.astype(str).str.zfill(10)
sas = tg[tg.TEAM_ABBREVIATION == "SAS"].set_index("GID")
sl = pd.concat([pd.read_csv(f"data/shots_league_{s}.csv", usecols=["GAME_ID", "PLAYER_ID", "LOC_X", "LOC_Y", "SHOT_MADE_FLAG", "ACTION_TYPE", "SHOT_TYPE"]) for s in ["2025-26", "2026-27"]])
sl["GID"] = sl.GAME_ID.astype(str).str.zfill(10); sl = sl[sl.PLAYER_ID == WEMBY]
U = lambda x: np.clip((x + 250) / 500, 0, 1); V = lambda y: np.clip((y + 50) / 400, 0, 1)
def clusters(xy, w, k, kind, scale):
    if len(xy) == 0: return []
    k = min(k, len(xy))
    km = KMeans(k, n_init=4, random_state=0).fit(xy, sample_weight=w)
    out = []
    for j in range(k):
        m = km.labels_ == j
        out.append([round(float(U(km.cluster_centers_[j, 0])), 3), round(float(V(km.cluster_centers_[j, 1])), 3), round(float(w[m].sum() * scale), 3), kind])
    return out
def tier(p):
    return 5 if p <= 6e-7 else 4 if p < 1e-5 else 3 if p < 1e-3 else 2 if p < 1e-2 else 1
cards = []
for i, r in enumerate(W.sort_values("GAME_DATE").itertuples(), 1):
    s_ = sl[sl.GID == r.GID]; d = D[(D.DEF_ID == WEMBY) & (D.GID == r.GID)]
    wo = np.where(s_.SHOT_MADE_FLAG == 1, 1 + np.hypot(s_.LOC_X, s_.LOC_Y) / 120, .25).astype(float)
    balls = clusters(s_[["LOC_X", "LOC_Y"]].values.astype(float), wo, 12, 0, .45)
    blk = d[d.BLK_ME == 1]
    balls += [[round(float(U(x)), 3), round(float(V(y)), 3), 1.4, 1] for x, y in blk[["LOC_X", "LOC_Y"]].values][:6]
    miss = d[(d.SHOT_MADE_FLAG == 0) & (d.BLK_ME == 0)]
    balls += clusters(miss[["LOC_X", "LOC_Y"]].values.astype(float), np.ones(len(miss)), 12 - min(6, len(blk)), 1, .22)
    t = sas.loc[r.GID] if r.GID in sas.index else None
    made = s_[s_.SHOT_MADE_FLAG == 1]
    # pose dominante : où a-t-il le plus dominé ce soir-là ?
    rim = made.ACTION_TYPE.str.contains("Dunk|Layup|Tip|Putback|Alley|Finger", case=False)
    rim_pts = 2 * int(rim.sum()); jump_pts = int(((~rim) * np.where(made.SHOT_TYPE == "3PT Field Goal", 3, 2)).sum())
    if (r.DEF - r.ATT > .4 and r.BLK >= 3) or r.BLK >= 6: pose = "contre"
    elif rim_pts >= jump_pts: pose = "dunk"
    else: pose = "tir"
    cards.append(dict(pose=pose, rim_pts=rim_pts, jump_pts=jump_pts, no=i, d=r.GAME_DATE.strftime("%Y-%m-%d"), s=r.SEASON, opp=opp(r.MATCHUP), home="vs." in r.MATCHUP,
                      pts=int(r.PTS), reb=int(r.REB), ast=int(r.AST), blk=int(r.BLK), min=round(float(r.MIN)),
                      p=float(r.p_humain), r=round(float(r.rarete), 2), tier=tier(r.p_humain),
                      att=round(r.ATT, 2), dfn=round(r.DEF, 2), fga=int(len(s_)), fgm=int(len(made)),
                      warm=round(float(np.clip(.5 + (r.ATT - r.DEF) / 6, .12, .88)), 3),
                      wl=None if t is None else t.WL, sas=None if t is None else int(t.PTS), op=None if t is None else int(t.PTS - t.PLUS_MINUS),
                      marks_blk=blk[["LOC_X", "LOC_Y"]].values.tolist(), marks_made=made[["LOC_X", "LOC_Y"]].values.tolist(),
                      balls=balls))
stats = dict(blk=int(wb.shape[0]), blk_exp_ratio=2.79, rare100=int((W.p_humain < .01).sum()), rare1000=int((W.p_humain < .001).sum()),
             n=len(W), human_games=len(H), players_scanned=len(bio) + 0)
out = dict(cohort=cohort, others=others, games=games, human=human, shots=shots, blocks=blocks, cards=cards, stats=stats)
open("alien/data.js", "w", encoding="utf-8").write("window.DATA=" + json.dumps(out, ensure_ascii=False, separators=(",", ":")) + ";")
print({k: (len(v) if isinstance(v, list) else v) for k, v in out.items()})
print([(c["d"], c["opp"], c["pts"], c["blk"]) for c in cards])
print([(c["name"], round(c["p"], 4)) for c in cohort][:3], cohort[-3:])
