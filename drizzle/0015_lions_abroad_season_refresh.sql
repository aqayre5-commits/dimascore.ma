CREATE TABLE "lions_abroad_season_refresh" (
  "player_id" bigint NOT NULL CONSTRAINT "lions_abroad_season_refresh_player_id_players_id_fk"
    REFERENCES "players" ("id") ON DELETE CASCADE,
  "club_id" bigint NOT NULL CONSTRAINT "lions_abroad_season_refresh_club_id_teams_id_fk"
    REFERENCES "teams" ("id") ON DELETE CASCADE,
  "season_year" integer NOT NULL,
  "attempted_at" timestamp with time zone,
  "checked_at" timestamp with time zone,
  "claim_token" uuid,
  "claim_until" timestamp with time zone,
  PRIMARY KEY ("player_id", "club_id", "season_year")
);
