from nba_api.stats.endpoints import shotchartdetail
import pandas as pd
# one call: every shot of the league in 2025-26 regular season
r = shotchartdetail.ShotChartDetail(team_id=0, player_id=0, season_nullable="2025-26",
        season_type_all_star="Regular Season", context_measure_simple="FGA", timeout=180)
df = r.get_data_frames()[0]
df.to_csv("data/shots_league_2025-26.csv", index=False)
print(df.shape)
bigs = pd.read_csv("data/bigs_2025-26.csv")
s = df[df.PLAYER_ID.isin(bigs.PLAYER_ID)]
s.to_csv("data/shots_bigs_2025-26.csv", index=False)
print("tirs des grands:", len(s), "| Wemby:", (s.PLAYER_NAME=="Victor Wembanyama").sum())
print(df.columns.tolist())
