import { fnv1a } from "../base";
import type { TeamPlayer, TeamRecord } from "./types";

/**
 * Builds a stable id-based fingerprint for a team.
 * Covers team-identity fields (name + abbreviation, case-insensitive) plus the
 * team's stable `id` as the entropy source.
 * Roster changes do NOT affect the fingerprint — the same team remains the same
 * fingerprint after trades, roster edits, or any player moves.
 * Used for team-level duplicate detection on import.
 */
export function buildTeamFingerprint(
  team: Pick<TeamRecord, "id" | "name" | "abbreviation">,
): string {
  const key = team.name.toLowerCase() + "|" + (team.abbreviation ?? "").toLowerCase();
  return fnv1a(team.id + key);
}

const withoutFielding = <T extends { fielding?: number }>(
  stats: T | undefined,
): Omit<T, "fielding"> | undefined => {
  if (!stats) return undefined;
  const { fielding: _, ...rest } = stats;
  return rest;
};

/**
 * Computes a content-based signature for a single player.
 * Covers only name, role, and stats (batting for hitters; pitching for pitchers).
 * The player `id` is intentionally excluded so that duplicate detection and
 * bundle integrity are both content-driven.
 *
 * Design notes:
 *   - `position`, `handedness`, `jerseyNumber`, `look`, `pitchingRole` are intentionally excluded:
 *     these are editable after creation and must not invalidate a previously issued sig.
 *   - The `fielding` rating is excluded for the same reason, and because it is filled in
 *     when a player gets a new ID.
 *   - For pure hitters `pitching` is `undefined`. `JSON.stringify` omits `undefined` values
 *     consistently on both the export side and the re-import side, so the sig is
 *     deterministic across round-trips with no special normalisation needed.
 *
 * The sig serves two purposes:
 *   1. Integrity checksum: detects accidental corruption or truncation of exported bundles
 *      on round-trip. This is NOT cryptographic.
 *   2. Duplicate detection: a player whose sig matches one already in the DB is a likely
 *      duplicate even if imported with a different ID.
 */
export function buildPlayerSig(
  player: Pick<TeamPlayer, "name" | "role" | "batting" | "pitching">,
): string {
  const { name, role } = player;
  const batting = withoutFielding(player.batting);
  const pitching = withoutFielding(player.pitching);
  return fnv1a(JSON.stringify({ name, role, batting, pitching }));
}
