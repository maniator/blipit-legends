import {
  buildRoster as buildRosterWith,
  type RosterInput,
  sanitizePlayer as sanitizePlayerWith,
  type SanitizePlayerOptions,
} from "@blipit/league";

import { generatePlayerId } from "@storage/generateId";
import type { TeamPlayer, TeamRoster } from "@storage/types";

export {
  clampPlayerStats,
  clampStat,
  DEFAULT_BATTING_STAMINA,
  DEFAULT_PITCHING_STAMINA,
  HITTER_STAT_CAP,
  pinFielding,
  PITCHER_STAT_CAP,
  requireNonEmpty,
  requireTeamColors,
  ROSTER_SCHEMA_VERSION,
  sanitizeAbbreviation,
  STAT_MAX,
  STAT_MIN,
  validatePlayerStatCaps,
  type ValidatePlayerStatCapsOptions,
} from "@blipit/league";

export const sanitizePlayer = (
  player: TeamPlayer,
  options: Omit<SanitizePlayerOptions, "newPlayerId">,
): TeamPlayer => sanitizePlayerWith(player, { ...options, newPlayerId: generatePlayerId });

export const buildRoster = (input: RosterInput): TeamRoster =>
  buildRosterWith(input, { newPlayerId: generatePlayerId });
