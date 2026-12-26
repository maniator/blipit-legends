import type { TeamBatterPlayer, TeamPitcherPlayer, TeamPlayer, TeamWithRoster } from "../teams";

let made = 0;
const newId = (prefix: string) => `${prefix}_${++made}`;

/** A player with a new ID each time, and otherwise the same average numbers. */
export function makePlayer(
  overrides?: Partial<TeamBatterPlayer> & { role?: "batter" },
): TeamBatterPlayer;
export function makePlayer(
  overrides: Partial<TeamPitcherPlayer> & { role: "pitcher" },
): TeamPitcherPlayer;
export function makePlayer(overrides: Partial<TeamPlayer> = {}): TeamPlayer {
  if (overrides.role === "pitcher") {
    return {
      id: newId("p"),
      name: "Alice",
      role: "pitcher",
      pitching: { velocity: 50, control: 50, movement: 50, stamina: 50 },
      position: "SP",
      handedness: "R",
      ...overrides,
    };
  }

  return {
    id: newId("p"),
    name: "Alice",
    role: "batter",
    batting: { contact: 50, power: 50, speed: 50, stamina: 50 },
    position: "CF",
    handedness: "R",
    ...(overrides as Partial<TeamBatterPlayer>),
  };
}

/** A team with a new ID each time and one player: too small to play, enough to compare. */
export const makeTeam = (overrides: Partial<TeamWithRoster> = {}): TeamWithRoster => ({
  id: newId("ct"),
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
