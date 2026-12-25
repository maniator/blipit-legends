/**
 * Works out a seed from the season, the slot and the teams. Every league game had one of these
 * before 2026-12-25. Now seeds are random, and this is left for the playoffs of seasons that had
 * begun by then, and for games beyond the usual length of a series.
 *
 * Contract (binding — do not change without bumping _bmad-output/planning-artifacts/league-mode-distillate/02-data-model-routing-schedule.md):
 *   1. input  = `${seasonId}:r${seasonRoundIdx}:g${gameInSeriesIdx}:${homeCustomTeamId}:${awayCustomTeamId}`
 *   2. hash   = fnv1a(input)          // 8-char hex string
 *   3. uint32 = parseInt(hash, 16) >>> 0
 *   4. return uint32.toString(36)     // base-36 lowercase
 *
 * The result is stored on `seasonGames.derivedSeed` when the game is added.
 * All sim code reads the cached value — never recomputes — so the seed is stable
 * even if this implementation changes in a later phase.
 *
 * NEVER pass the raw coordinate string into `reinitSeed`.
 * The colon separator is not base-36-safe and would silently break mulberry32
 * determinism.
 */
import { fnv1a } from "../base";

interface DeriveScheduledGameSeedInput {
  seasonId: string;
  seasonRoundIdx: number;
  gameInSeriesIdx: number;
  /** Stable customTeamId (not the per-season seasonTeamId). */
  homeCustomTeamId: string;
  /** Stable customTeamId (not the per-season seasonTeamId). */
  awayCustomTeamId: string;
}

export function deriveScheduledGameSeed(input: DeriveScheduledGameSeedInput): string {
  const seedInput =
    `${input.seasonId}:r${input.seasonRoundIdx}:g${input.gameInSeriesIdx}:` +
    `${input.homeCustomTeamId}:${input.awayCustomTeamId}`;
  const hash = fnv1a(seedInput);
  const uint32 = parseInt(hash, 16) >>> 0;
  return uint32.toString(36);
}
