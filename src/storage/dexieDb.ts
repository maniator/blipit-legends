import Dexie, { type Table } from "dexie";

import type {
  BatterGameStatRecord,
  CompletedGameRecord,
  EngineEventsRecord,
  EngineGameRecord,
  EventRecord,
  PitcherGameStatRecord,
  PlayerRecord,
  SaveRecord,
  SeasonGameRecord,
  SeasonPlayerStateRecord,
  SeasonRecord,
  SeasonTeamRecord,
  TeamRecord,
} from "./types";

/** Reserved for a future migration protocol; no completion marker is defined yet. */
export interface MigrationMetadata {
  id: string;
  value: unknown;
}

/**
 * Inactive storage foundation. Creating an instance does not open it or access the RxDB data.
 * The caller must supply a separate database name.
 */
export class BallgameDexieDb extends Dexie {
  declare saves: Table<SaveRecord, string>;
  declare events: Table<EventRecord, string>;
  declare teams: Table<TeamRecord, string>;
  declare players: Table<PlayerRecord, string>;
  declare completedGames: Table<CompletedGameRecord, string>;
  declare batterGameStats: Table<BatterGameStatRecord, string>;
  declare pitcherGameStats: Table<PitcherGameStatRecord, string>;
  declare seasons: Table<SeasonRecord, string>;
  declare seasonTeams: Table<SeasonTeamRecord, string>;
  declare seasonGames: Table<SeasonGameRecord, string>;
  declare seasonPlayerState: Table<SeasonPlayerStateRecord, string>;
  declare engineGames: Table<EngineGameRecord, string>;
  declare engineEvents: Table<EngineEventsRecord, string>;
  declare migrationMetadata: Table<MigrationMetadata, string>;

  constructor(name: string) {
    super(name);
    this.version(1).stores({
      saves: "id, updatedAt",
      events: "id, saveId, [saveId+idx]",
      teams: "id, updatedAt, nameLowercase",
      players: "id, teamId",
      completedGames: "id, playedAt, [homeTeamId+playedAt], [awayTeamId+playedAt]",
      batterGameStats: "id, gameId, [playerId+createdAt], [teamId+createdAt]",
      pitcherGameStats: "id, gameId, [playerId+createdAt], [teamId+createdAt]",
      seasons: "id, status, createdAt",
      seasonTeams: "id, seasonId, leagueId, customTeamId",
      seasonGames: "id, seasonId, gameDay, status",
      seasonPlayerState: "id, seasonId, seasonTeamId",
      engineGames: "id, status, updated, seasonGameId",
      engineEvents: "id, gameId",
      migrationMetadata: "id",
    });
  }
}
