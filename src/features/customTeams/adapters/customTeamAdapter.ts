import type { Handedness, TeamCustomPlayerOverrides } from "@feat/gameplay/context/index";
import { playerWeightKg } from "@shared/utils/playerMeasurements";
import { BATTING_POSITIONS } from "@shared/utils/roster";

import type { TeamRecord, TeamWithRoster } from "@storage/types";

/**
 * Returns the stable game-session ID for a team.
 * In v1 all teams use their plain `ct_*` ID — no namespace prefix.
 */
export function customTeamToGameId(team: TeamWithRoster): string {
  return team.id;
}

/**
 * Returns the display name for a custom team (city + name, or just name).
 */
export function customTeamToDisplayName(team: Pick<TeamWithRoster, "city" | "name">): string {
  if (team.city) return `${team.city} ${team.name}`;
  return team.name;
}

/**
 * Maps the lineup section of a TeamWithRoster into the ordered array of
 * player IDs expected by the game's `lineupOrder` setup field.
 */
export function customTeamToLineupOrder(team: TeamWithRoster): string[] {
  return team.roster.lineup.map((p) => p.id);
}

/**
 * Returns the abbreviation for a custom team, or a safe short fallback.
 * Used by compact UI surfaces like the line score.
 *
 * @param gameId - The game-session team string (e.g. `"ct_123"`).
 * @param teams  - List of known custom team docs for lookup.
 */
export function customTeamToAbbreviation(
  gameId: string,
  teams: TeamWithRoster[],
): string | undefined {
  const doc = teams.find((t) => t.id === gameId);
  if (!doc) return undefined;
  if (doc.abbreviation) return doc.abbreviation;
  // Fallback: first 3 chars of team name (uppercase)
  return doc.name.trim().toUpperCase().slice(0, 3) || undefined;
}

/**
 * Returns the full display label for a team.
 * In v1 all team IDs are plain `ct_*` strings — looked up directly by ID.
 *
 * @param gameId  - The game-session team string (e.g. `"ct_123"`).
 * @param teams   - Known custom team docs for lookup.
 */
export function resolveTeamLabel(
  gameId: string,
  teams: Pick<TeamRecord, "id" | "name" | "city" | "abbreviation">[],
): string {
  const doc = teams.find((t) => t.id === gameId);
  if (!doc) return "Unknown Team";
  return doc.city ? `${doc.city} ${doc.name}` : doc.name;
}

/**
 * Replaces all team ID tokens in a string with their resolved display labels.
 * Used to sanitize free-text fields (save names, TTS strings) that may contain
 * raw `ct_*` team IDs.
 */
export function resolveCustomIdsInString(
  text: string,
  teams: Pick<TeamRecord, "id" | "name" | "city" | "abbreviation">[],
): string {
  return text.replace(/ct_[^\s"',]+/g, (id) => resolveTeamLabel(id, teams));
}

/**
 * Resolves human-readable team labels for a restored save's game state.
 *
 * The parameter uses `teamLabels?: [string, string]` (optional) rather than the
 * full `State` type because legacy saves may not carry this field at all at
 * runtime, even though `State` declares it as required. The optional shape
 * accurately reflects the actual runtime data coming from persisted snapshots.
 *
 * Legacy saves may lack `teamLabels` or carry raw game IDs as labels (when
 * `teamLabels` was auto-populated from the `teams` array before display names
 * were stored separately). In those cases the labels are resolved from the
 * current custom team docs so reducer log messages use readable names.
 * New saves that already carry display names are returned unchanged.
 */
export function resolveRestoreLabels(
  state: { teams: [string, string]; teamLabels?: [string, string] },
  customTeams: TeamWithRoster[],
): [string, string] {
  const existing = state.teamLabels;
  const needsResolution =
    !existing || existing.some((l, i) => typeof l === "string" && l === state.teams[i]);
  return needsResolution
    ? [resolveTeamLabel(state.teams[0], customTeams), resolveTeamLabel(state.teams[1], customTeams)]
    : existing;
}

type ModPreset = -20 | -10 | -5 | 0 | 5 | 10 | 20;
type PitcherRoleLike = "pitcher" | "SP" | "RP" | "SP/RP" | undefined;

/** Rounds a raw offset to the nearest valid ModPreset value. */
function clampMod(offset: number): ModPreset {
  const presets: ModPreset[] = [-20, -10, -5, 0, 5, 10, 20];
  return presets.reduce((best, p) => (Math.abs(p - offset) < Math.abs(best - offset) ? p : best));
}

const isSupportedPitcherRole = (role: unknown): role is PitcherRoleLike =>
  role === undefined || role === "pitcher" || role === "SP" || role === "RP" || role === "SP/RP";

const physicalOf = (
  look: { height: number; bulk?: number; softness?: number; weightKg?: number } | undefined,
  legacyMeasurements: boolean,
) => {
  if (!look) return {};
  const heightCm = Number.isFinite(look.height) ? look.height : undefined;
  const weightKg = playerWeightKg(
    legacyMeasurements ? { height: look.height, weightKg: look.weightKg } : look,
  );
  return heightCm === undefined && weightKg === undefined
    ? {}
    : {
        physical: {
          ...(heightCm !== undefined && { heightCm }),
          ...(weightKg !== undefined && { weightKg }),
        },
      };
};

/**
 * Maps a TeamWithRoster's batting stats into the `TeamCustomPlayerOverrides`
 * shape consumed by the game's `setTeams` action.
 *
 * Stat modifier scale: the game uses ModPreset offsets (-20…+20) relative to
 * a baseline. For custom teams we store absolute stats (0–100), so we convert
 * by expressing each stat as an offset from 60 (the midpoint of 40–80 typical
 * range), clamped to valid ModPreset values.
 */
export function customTeamToPlayerOverrides(
  team: TeamWithRoster,
  { legacyMeasurements = false }: { legacyMeasurements?: boolean } = {},
): TeamCustomPlayerOverrides {
  const overrides: TeamCustomPlayerOverrides = {};
  for (const player of [...team.roster.lineup, ...(team.roster.bench ?? [])]) {
    // Allow role === undefined (legacy DB entries saved before schema v1 when
    // role was optional) as well as role === "batter". Mirrors the guard in
    // validateCustomTeamForGame so a player that passes validation is never
    // silently skipped here.
    if (player.role !== undefined && player.role !== "batter") continue;
    overrides[player.id] = {
      nickname: player.name,
      ...(player.position ? { position: player.position } : {}),
      ...(player.handedness ? { handedness: player.handedness } : {}),
      ...(player.throwingHand !== undefined && { throwingHand: player.throwingHand }),
      ...physicalOf(player.look, legacyMeasurements),
      contactMod: clampMod(player.batting.contact - 60),
      powerMod: clampMod(player.batting.power - 60),
      speedMod: clampMod(player.batting.speed - 60),
      staminaMod: clampMod((player.batting.stamina ?? 60) - 60),
      stats: {
        contact: player.batting.contact,
        power: player.batting.power,
        speed: player.batting.speed,
        stamina: player.batting.stamina ?? 60,
      },
      ...(player.batting.fielding !== undefined && { fielding: player.batting.fielding }),
    };
  }

  for (const player of team.roster.pitchers) {
    if (!isSupportedPitcherRole(player.role)) continue;
    const pitching = player.pitching;
    if (!pitching) continue;
    const existing = overrides[player.id] ?? {
      nickname: player.name,
      ...(player.position ? { position: player.position } : {}),
      ...(player.handedness ? { handedness: player.handedness } : {}),
    };
    overrides[player.id] = {
      ...existing,
      ...physicalOf(player.look, legacyMeasurements),
      ...(player.pitchingRole ? { pitchingRole: player.pitchingRole } : {}),
      velocityMod: clampMod((pitching.velocity ?? 60) - 60),
      controlMod: clampMod((pitching.control ?? 60) - 60),
      movementMod: clampMod((pitching.movement ?? 60) - 60),
      staminaMod: clampMod((pitching.stamina ?? 60) - 60),
      stats: {
        ...existing.stats,
        velocity: pitching.velocity ?? 60,
        control: pitching.control ?? 60,
        movement: pitching.movement ?? 60,
        stamina: pitching.stamina ?? 60,
      },
      ...(pitching.fielding !== undefined && { fielding: pitching.fielding }),
    };
  }

  return overrides;
}

/**
 * Returns a lookup of playerId -> handedness for every rostered player.
 * Only players with an explicit handedness field are included; players without
 * one are intentionally omitted so that the gameplay layer's deterministic
 * fallback (`deterministicHandednessForPlayerId`) is reached and produces a
 * stable hash-distributed R/L/S variety for any legacy DB entries.
 */
export function customTeamToHandednessMap(team: TeamWithRoster): Record<string, Handedness> {
  const handednessByPlayer: Record<string, Handedness> = {};
  const allPlayers = [...team.roster.lineup, ...(team.roster.bench ?? []), ...team.roster.pitchers];
  for (const player of allPlayers) {
    if (player.handedness) {
      handednessByPlayer[player.id] = player.handedness;
    }
  }
  return handednessByPlayer;
}

/**
 * Returns the ordered list of bench player IDs for a custom team.
 * Used to populate `rosterBench` when a custom team game is started.
 */
export function customTeamToBenchRoster(team: TeamWithRoster): string[] {
  return (team.roster.bench ?? []).map((p) => p.id);
}

/**
 * Returns the ordered list of pitcher IDs for a custom team.
 * Used to populate `rosterPitchers` when a custom team game is started.
 */
export function customTeamToPitcherRoster(team: TeamWithRoster): string[] {
  return team.roster.pitchers.map((p) => p.id);
}

/**
 * Validates a custom team document for use in a game.
 * Returns null if valid, or an error message string describing what's wrong.
 *
 * Used by NewGameDialog to block game start with invalid (including legacy) teams.
 */
export function validateCustomTeamForGame(team: TeamWithRoster): string | null {
  const unsupportedRoleMessage = (
    context: "a lineup player" | "a bench player" | "a pitcher entry",
    role: string,
    expectedRole: "batter" | "pitcher",
  ) =>
    `"${team.name}" has ${context} with unsupported role "${role}". ` +
    `Edit the team and set these entries to role "${expectedRole}".`;

  if (!team.name || !team.name.trim()) {
    return `Team has no name. Please edit it before starting a game.`;
  }
  const lineup = team.roster?.lineup ?? [];
  if (lineup.length === 0) {
    return `"${team.name}" has no lineup players. Edit the team to add batters before starting.`;
  }
  const pitchers = team.roster?.pitchers ?? [];
  if (pitchers.length === 0) {
    return `"${team.name}" has no pitchers. Edit the team to add at least one pitcher before starting.`;
  }
  // Validate each lineup player has a non-empty name.
  for (const player of lineup) {
    if (player.role !== undefined && player.role !== "batter") {
      return unsupportedRoleMessage("a lineup player", player.role, "batter");
    }
    if (!player.name || !player.name.trim()) {
      return `"${team.name}" has a lineup player with no name. Edit the team to fix it before starting.`;
    }
  }
  // Validate each bench player uses the supported batter role.
  for (const player of team.roster?.bench ?? []) {
    if (player.role !== undefined && player.role !== "batter") {
      return unsupportedRoleMessage("a bench player", player.role, "batter");
    }
  }
  // Validate each pitcher has a non-empty name.
  for (const pitcher of pitchers) {
    if (!isSupportedPitcherRole(pitcher.role)) {
      return unsupportedRoleMessage("a pitcher entry", pitcher.role, "pitcher");
    }
    if (!pitcher.name || !pitcher.name.trim()) {
      return `"${team.name}" has a pitcher with no name. Edit the team to fix it before starting.`;
    }
  }
  // Validate starting lineup has exactly one of each required position (no duplicates, no missing).
  const lineupPosCounts = new Map<string, number>();
  for (const player of lineup) {
    const pos = player.position ?? "";
    if (pos) lineupPosCounts.set(pos, (lineupPosCounts.get(pos) ?? 0) + 1);
  }
  const duplicatePos = BATTING_POSITIONS.filter((pos) => (lineupPosCounts.get(pos) ?? 0) > 1);
  const missingPos = BATTING_POSITIONS.filter((pos) => !lineupPosCounts.has(pos));
  if (duplicatePos.length > 0) {
    return `"${team.name}" starting lineup has duplicate position(s): ${duplicatePos.join(", ")}. Edit the team to fix it.`;
  }
  if (missingPos.length > 0) {
    return `"${team.name}" starting lineup is missing position(s): ${missingPos.join(", ")}. Edit the team to fix it.`;
  }
  return null;
}
