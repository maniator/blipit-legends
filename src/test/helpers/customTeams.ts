import { demoRoster } from "@feat/customTeams/generation/demoRoster";
import { DEMO_TEAMS } from "@feat/customTeams/generation/demoTeams";

import { generatePlayerId, generateTeamId } from "@storage/generateId";
import type {
  TeamBatterPlayer,
  TeamPitcherPlayer,
  TeamPlayer,
  TeamRoster,
  TeamWithRoster,
} from "@storage/types";

/**
 * Creates a minimal `TeamPlayer` for unit tests with optional field overrides.
 * The generated `id` is random so each call produces a distinct player.
 *
 * This is an intentionally minimal fixture — it is **not** required to pass store
 * validation. Use it directly when testing logic that only needs a `TeamPlayer`
 * shape; use `makeCustomTeamStore` + `createCustomTeam` when you need a fully
 * store-validated player with `sanitizePlayer` enforced.
 *
 * Default stats (50 / 50 / 50) are within the valid range and satisfy the
 * HITTER_STAT_CAP (contact + power + speed ≤ 150).
 */
export function makePlayer(
  overrides?: Partial<TeamBatterPlayer> & { role?: "batter" },
): TeamBatterPlayer;
export function makePlayer(
  overrides: Partial<TeamPitcherPlayer> & { role: "pitcher" },
): TeamPitcherPlayer;
export function makePlayer(overrides: Partial<TeamPlayer> = {}): TeamPlayer {
  if (overrides.role === "pitcher") {
    return {
      id: generatePlayerId(),
      name: "Alice",
      role: "pitcher",
      pitching: { velocity: 50, control: 50, movement: 50, stamina: 50 },
      position: "SP",
      handedness: "R",
      ...overrides,
    };
  }

  return {
    id: generatePlayerId(),
    name: "Alice",
    role: "batter",
    batting: { contact: 50, power: 50, speed: 50, stamina: 50 },
    position: "CF",
    handedness: "R",
    ...(overrides as Partial<TeamBatterPlayer>),
  };
}

/**
 * Creates a minimal `TeamWithRoster` for unit tests with optional field overrides.
 * The generated `id` is random so each call produces a distinct team.
 *
 * This is an intentionally minimal fixture — it contains one lineup player and no
 * pitchers, which would fail store validation but is sufficient for tests that only
 * need a `TeamWithRoster` shape (export/import, fingerprint, prescan, etc.).
 * Use `makeCustomTeamStore` + `createCustomTeam` when you need a fully validated
 * team with `buildRoster`/`sanitizePlayer` enforced.
 */
export const makeTeam = (overrides: Partial<TeamWithRoster> = {}): TeamWithRoster => ({
  id: generateTeamId(),
  schemaVersion: 1,
  createdAt: "2024-01-01T00:00:00.000Z",
  updatedAt: "2024-01-01T00:00:00.000Z",
  name: "Test Team",
  nameLowercase: "test team",
  roster: {
    schemaVersion: 1,
    lineup: [makePlayer({ name: "Alice" })],
    bench: [],
    pitchers: [],
  },
  metadata: { archived: false },
  ...overrides,
});

/**
 * The players of a whole team of 26, all with ids of `teamId`. Fewer `pitchers` make it short, and
 * fewer `hitters` one that can't play.
 */
export const rosterOf = (teamId: string, pitchers = 13, hitters = 13): TeamRoster => {
  const roster = demoRoster(DEMO_TEAMS[0]);
  const withIds = (players: TeamPlayer[], section: string) =>
    players.map((player, i) => ({ ...player, id: `${teamId}_${section}${i}` }));
  const lineup = withIds(roster.lineup, "l").slice(0, hitters);
  return {
    schemaVersion: 1,
    lineup,
    bench: withIds(roster.bench, "b").slice(0, hitters - lineup.length),
    pitchers: withIds(roster.pitchers, "p").slice(0, pitchers),
  };
};
