import type { TeamPlayer, TeamWithRoster } from "@storage/types";

export { buildPlayerSig, buildTeamFingerprint } from "@blipit/league";

export const CUSTOM_TEAM_EXPORT_FORMAT_VERSION = 1 as const;
/** Signing key for custom-teams exports — change alongside CUSTOM_TEAM_EXPORT_FORMAT_VERSION. */
export const TEAMS_EXPORT_KEY = "ballgame:teams:v1";

export const PLAYER_EXPORT_FORMAT_VERSION = 1 as const;
/** Signing key for individual-player exports. */
export const PLAYER_EXPORT_KEY = "ballgame:player:v1";

/** `TeamPlayer` carrying the export-only `sig` field before it is stripped for DB storage. */
export type TeamPlayerWithSig = TeamPlayer & { sig?: string };

/** Returns a copy of `player` with its `sig` field stripped (export-only metadata). */
export function stripPlayerSig(player: TeamPlayer): TeamPlayer {
  if (!("sig" in player)) return player;

  const { sig: _, ...rest } = player as TeamPlayer & { sig?: string };
  return rest as TeamPlayer;
}

/** Returns a team doc with all player `sig` fields removed from every roster slot. */
export function stripTeamPlayerSigs(team: TeamWithRoster): TeamWithRoster {
  return {
    ...team,
    roster: {
      ...team.roster,
      lineup: team.roster.lineup.map(stripPlayerSig),
      bench: (team.roster.bench ?? []).map(stripPlayerSig),
      pitchers: team.roster.pitchers.map(stripPlayerSig),
    },
  };
}
