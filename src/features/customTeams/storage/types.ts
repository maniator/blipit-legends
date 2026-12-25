import type { TeamWithRoster } from "@blipit/league";

export type {
  BatterPlayerRecord,
  CreateCustomTeamInput,
  CustomTeamMetadata,
  JerseyFront,
  JerseyStripes,
  PitcherPlayerRecord,
  PlayerLook,
  PlayerRecord,
  TeamBatterPlayer,
  TeamColors,
  TeamJersey,
  TeamLogoChoice,
  TeamPitcherPlayer,
  TeamPlayer,
  TeamPlayerBatting,
  TeamPlayerPitching,
  TeamRecord,
  TeamRoster,
  TeamWithRoster,
  UpdateCustomTeamInput,
} from "@blipit/league";

/** Keyed JSON export format for custom teams. */
export interface ExportedCustomTeams {
  type: "customTeams";
  formatVersion: 1;
  exportedAt: string;
  appVersion?: string;
  payload: {
    teams: TeamWithRoster[];
  };
  /** FNV-1a 32-bit signature of TEAMS_EXPORT_KEY + JSON.stringify(payload) */
  sig: string;
}
