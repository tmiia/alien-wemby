from nba_api.stats.endpoints import leaguedashplayerbiostats
SEASON = "2025-26"
df = leaguedashplayerbiostats.LeagueDashPlayerBioStats(season=SEASON, timeout=60).get_data_frames()[0]
df.to_csv("data/bio_2025-26.csv", index=False)
print(df.shape)
bigs = df[(df.PLAYER_HEIGHT_INCHES >= 84) & (df.GP >= 25)].sort_values("PLAYER_HEIGHT_INCHES", ascending=False)
print(len(bigs), "grands joueurs >= 7'0\" et 25 matchs")
print(bigs[["PLAYER_NAME","TEAM_ABBREVIATION","PLAYER_HEIGHT","GP","PTS","REB"]].to_string(index=False))
bigs.to_csv("data/bigs_2025-26.csv", index=False)
