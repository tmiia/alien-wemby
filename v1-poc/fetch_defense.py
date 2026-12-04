import time, pandas as pd
from nba_api.stats.endpoints import leaguedashptdefend, leaguedashplayerstats, leaguehustlestatsplayer
S = "2025-26"
rim = leaguedashptdefend.LeagueDashPtDefend(season=S, defense_category="Less Than 6Ft", per_mode_simple="Totals", timeout=120).get_data_frames()[0]; time.sleep(1)
base = leaguedashplayerstats.LeagueDashPlayerStats(season=S, per_mode_detailed="Totals", timeout=120).get_data_frames()[0]; time.sleep(1)
hustle = leaguehustlestatsplayer.LeagueHustleStatsPlayer(season=S, per_mode_time="Totals", timeout=120).get_data_frames()[0]
rim.to_csv("data/rim_def.csv", index=False); base.to_csv("data/base.csv", index=False); hustle.to_csv("data/hustle.csv", index=False)
print(rim.columns.tolist()); print(hustle.columns.tolist())
