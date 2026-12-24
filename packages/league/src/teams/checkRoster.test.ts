import { describe, expect, it } from "vitest";

import {
  buildRoster as buildRosterWith,
  clampPlayerStats,
  clampStat,
  pinFielding,
  requireNonEmpty,
  requireTeamColors,
  ROSTER_SCHEMA_VERSION,
  type RosterInput,
  sanitizeAbbreviation,
  sanitizePlayer as sanitizePlayerWith,
  type SanitizePlayerOptions,
  STAT_MAX,
  STAT_MIN,
  validatePlayerStatCaps,
} from "./checkRoster";
import { estimatedFielding } from "./fielding";
import { buildPlayerSig } from "./fingerprints";
import { HITTER_STAT_CAP, PITCHER_STAT_CAP } from "./statCaps";
import type { TeamBatterPlayer, TeamPitcherPlayer, TeamPlayer } from "./types";

const newPlayerId = () => "p_new";
const sanitizePlayer = (player: TeamPlayer, options: Omit<SanitizePlayerOptions, "newPlayerId">) =>
  sanitizePlayerWith(player, { ...options, newPlayerId });
const buildRoster = (input: RosterInput) => buildRosterWith(input, { newPlayerId });

function makePlayer(overrides?: Partial<TeamBatterPlayer> & { role?: "batter" }): TeamBatterPlayer;
function makePlayer(overrides: Partial<TeamPitcherPlayer> & { role: "pitcher" }): TeamPitcherPlayer;
function makePlayer(overrides: Partial<TeamPlayer> = {}): TeamPlayer {
  if (overrides.role === "pitcher") {
    return {
      id: "p1",
      name: "Test Player",
      role: "pitcher",
      pitching: { velocity: 50, control: 50, movement: 50, stamina: 50 },
      position: "SP",
      handedness: "R",
      ...overrides,
    };
  }

  return {
    id: "p1",
    name: "Test Player",
    role: "batter",
    batting: { contact: 50, power: 50, speed: 50, stamina: 50 },
    position: "CF",
    handedness: "R",
    ...(overrides as Partial<TeamBatterPlayer>),
  };
}

describe("constants", () => {
  it("STAT_MIN is 0", () => expect(STAT_MIN).toBe(0));
  it("STAT_MAX is 100", () => expect(STAT_MAX).toBe(100));
  it("ROSTER_SCHEMA_VERSION is 1", () => expect(ROSTER_SCHEMA_VERSION).toBe(1));
});

describe("requireNonEmpty", () => {
  it("returns trimmed string for valid input", () => {
    expect(requireNonEmpty("  hello  ", "field")).toBe("hello");
  });

  it("throws on empty string", () => {
    expect(() => requireNonEmpty("", "myField")).toThrow("myField must be a non-empty string");
  });

  it("throws on whitespace-only string", () => {
    expect(() => requireNonEmpty("   ", "myField")).toThrow("myField must be a non-empty string");
  });

  it("throws on non-string", () => {
    expect(() => requireNonEmpty(42, "myField")).toThrow("myField must be a non-empty string");
    expect(() => requireNonEmpty(null, "myField")).toThrow("myField must be a non-empty string");
    expect(() => requireNonEmpty(undefined, "myField")).toThrow(
      "myField must be a non-empty string",
    );
  });
});

describe("sanitizeAbbreviation", () => {
  it("trims and uppercases valid abbreviation", () => {
    expect(sanitizeAbbreviation("  ny  ")).toBe("NY");
  });

  it("accepts 2-character abbreviation", () => {
    expect(sanitizeAbbreviation("SF")).toBe("SF");
  });

  it("accepts 3-character abbreviation", () => {
    expect(sanitizeAbbreviation("BOS")).toBe("BOS");
  });

  it("throws on 1-character abbreviation", () => {
    expect(() => sanitizeAbbreviation("A")).toThrow(
      'abbreviation must be 2–3 characters (got "A")',
    );
  });

  it("throws on 4-character abbreviation", () => {
    expect(() => sanitizeAbbreviation("LONG")).toThrow(
      'abbreviation must be 2–3 characters (got "LONG")',
    );
  });
});

describe("clampStat", () => {
  it("clamps values below STAT_MIN to 0", () => {
    expect(clampStat(-10)).toBe(0);
    expect(clampStat(-1)).toBe(0);
  });

  it("clamps values above STAT_MAX to 100", () => {
    expect(clampStat(101)).toBe(100);
    expect(clampStat(999)).toBe(100);
  });

  it("passes through in-range values", () => {
    expect(clampStat(0)).toBe(0);
    expect(clampStat(50)).toBe(50);
    expect(clampStat(100)).toBe(100);
  });

  it("returns STAT_MIN (0) for NaN input", () => {
    expect(clampStat(NaN)).toBe(0);
  });

  it("returns STAT_MIN (0) for Infinity input", () => {
    // Infinity is finite=false → defaults to STAT_MIN, then clamp → 0
    // (Infinity is not finite)
    expect(clampStat(Infinity)).toBe(0);
    expect(clampStat(-Infinity)).toBe(0);
  });
});

describe("clampPlayerStats", () => {
  it("defaults missing batting.stamina to 50 before clamping", () => {
    const player = {
      ...makePlayer(),
      batting: { contact: 50, power: 50, speed: 50 },
    } as unknown as TeamPlayer;
    const result = clampPlayerStats(player);
    if (result.role !== "batter") throw new Error("Expected batter player in test");
    expect(result.batting.stamina).toBe(50);
  });

  it("defaults missing pitching.stamina to 60 before clamping", () => {
    const player = {
      ...makePlayer({ role: "pitcher" }),
      pitching: { velocity: 50, control: 50, movement: 50 },
    } as unknown as TeamPlayer;
    const result = clampPlayerStats(player);
    if (result.role !== "pitcher") throw new Error("Expected pitcher player in test");
    expect(result.pitching.stamina).toBe(60);
  });
});

describe("sanitizePlayer", () => {
  it("preserves valid throwing hands and leaves unspecified hands absent", () => {
    expect(sanitizePlayer(makePlayer({ throwingHand: "L" }), { index: 0 })).toMatchObject({
      throwingHand: "L",
    });
    expect(sanitizePlayer(makePlayer(), { index: 0 })).not.toHaveProperty("throwingHand");
  });

  it.each([
    ["invalid hand", { ...makePlayer(), throwingHand: "S" }],
    ["pitcher with a separate hand", { ...makePlayer({ role: "pitcher" }), throwingHand: "L" }],
  ])("rejects %s", (_, player) => {
    const input = JSON.parse(JSON.stringify(player));
    expect(() => sanitizePlayer(input, { index: 0 })).toThrow("throwingHand");
  });

  it("trims player name", () => {
    const result = sanitizePlayer(makePlayer({ name: "  John Doe  " }), { index: 0 });
    expect(result.name).toBe("John Doe");
  });

  it("throws on empty player name", () => {
    expect(() => sanitizePlayer(makePlayer({ name: "" }), { index: 0 })).toThrow(
      "roster player[0].name must be a non-empty string",
    );
  });

  it("throws on invalid role", () => {
    const invalidRolePlayer = {
      id: "p1",
      name: "Test Player",
      role: "fielder",
      batting: { contact: 50, power: 50, speed: 50, stamina: 50 },
      position: "CF",
      handedness: "R",
    } as unknown as TeamPlayer;
    expect(() => sanitizePlayer(invalidRolePlayer, { index: 2 })).toThrow(
      'roster player[2].role must be "batter" or "pitcher"',
    );
  });

  it("throws when batting is missing", () => {
    const missingBatting = {
      id: "p1",
      name: "Test Player",
      role: "batter",
      batting: null,
      position: "CF",
      handedness: "R",
    } as unknown as TeamPlayer;
    expect(() => sanitizePlayer(missingBatting, { index: 0 })).toThrow(
      "roster player[0].batting is required",
    );
  });

  it("clamps batting stats", () => {
    const result = sanitizePlayer(
      makePlayer({ batting: { contact: 150, power: -5, speed: 50, stamina: 50 } }),
      {
        index: 0,
      },
    );
    if (result.role !== "batter") throw new Error("Expected batter player in test");
    expect(result.batting.contact).toBe(100);
    expect(result.batting.power).toBe(0);
    expect(result.batting.speed).toBe(50);
  });

  it("does not include playerSeed in output (legacy field stripped from PlayerRecord)", () => {
    const result = sanitizePlayer(makePlayer(), { index: 0 });
    expect("playerSeed" in result).toBe(false);
  });

  it("preserves non-temp player.id in output", () => {
    const player = makePlayer({ id: "import_player_42" });
    const result = sanitizePlayer(player, { index: 0 });
    expect(result.id).toBe("import_player_42");
  });

  it("remaps editor-temp player IDs", () => {
    const result = sanitizePlayer(makePlayer({ id: "ep_7" }), { index: 0 });
    expect(result.id).toMatch(/^p_/);
    expect(result.id).not.toBe("ep_7");
  });

  it("generates fingerprint", () => {
    const result = sanitizePlayer(makePlayer(), { index: 0 });
    expect(typeof result.fingerprint).toBe("string");
    expect(result.fingerprint!.length).toBeGreaterThan(0);
  });

  it("clamps pitching stats when present", () => {
    const result = sanitizePlayer(
      makePlayer({
        role: "pitcher",
        pitching: { velocity: 200, control: -10, movement: 55, stamina: 130 },
      }),
      { index: 0 },
    );
    if (result.role !== "pitcher") throw new Error("Expected pitcher player in test");
    expect(result.pitching.velocity).toBe(100);
    expect(result.pitching.control).toBe(0);
    expect(result.pitching.movement).toBe(55);
    expect(result.pitching.stamina).toBe(100);
  });

  it("clamps batting stamina when present", () => {
    const result = sanitizePlayer(
      makePlayer({ batting: { contact: 50, power: 50, speed: 50, stamina: -20 } }),
      {
        index: 0,
      },
    );
    if (result.role !== "batter") throw new Error("Expected batter player in test");
    expect(result.batting.stamina).toBe(0);
  });

  it("omits pitching when not provided", () => {
    const result = sanitizePlayer(makePlayer({ role: "batter" }), { index: 0 });
    expect(result.pitching).toBeUndefined();
  });

  it("accepts pitcher role", () => {
    const result = sanitizePlayer(
      makePlayer({
        role: "pitcher",
        pitching: { velocity: 60, control: 50, movement: 50, stamina: 60 },
      }),
      { index: 0 },
    );
    expect(result.role).toBe("pitcher");
  });

  it("throws when batting.stamina is undefined", () => {
    const player = {
      ...makePlayer(),
      batting: { contact: 50, power: 50, speed: 50 },
    } as unknown as TeamPlayer;
    expect(() => sanitizePlayer(player, { index: 0, section: "lineup" })).toThrow(
      "roster lineup[0].batting.stamina must be a finite number",
    );
  });

  it("throws when batting.stamina is null (malformed import)", () => {
    const player = {
      ...makePlayer(),
      batting: { contact: 50, power: 50, speed: 50, stamina: null },
    } as unknown as TeamPlayer;
    expect(() => sanitizePlayer(player, { index: 1, section: "bench" })).toThrow(
      "roster bench[1].batting.stamina must be a finite number",
    );
  });

  it("throws when pitching.stamina is undefined (legacy pitcher export missing stamina)", () => {
    const player = {
      ...makePlayer({ role: "pitcher" }),
      pitching: { velocity: 60, control: 50, movement: 50 },
    } as unknown as TeamPlayer;
    expect(() => sanitizePlayer(player, { index: 0, section: "pitchers" })).toThrow(
      "roster pitchers[0].pitching.stamina must be a finite number",
    );
  });

  it("throws when pitching.movement is undefined", () => {
    const player = {
      ...makePlayer({ role: "pitcher" }),
      pitching: { velocity: 60, control: 50, stamina: 60 },
    } as unknown as TeamPlayer;
    expect(() => sanitizePlayer(player, { index: 0, section: "pitchers" })).toThrow(
      "roster pitchers[0].pitching.movement must be a finite number",
    );
  });

  it("throws when pitching.stamina is null (malformed pitcher import)", () => {
    const player = {
      ...makePlayer({ role: "pitcher" }),
      pitching: { velocity: 60, control: 50, movement: 50, stamina: null },
    } as unknown as TeamPlayer;
    expect(() => sanitizePlayer(player, { index: 2, section: "pitchers" })).toThrow(
      "roster pitchers[2].pitching.stamina must be a finite number",
    );
  });

  it("throws when isBenchEligible is not a boolean", () => {
    const player = {
      ...makePlayer(),
      isBenchEligible: "yes",
    } as unknown as TeamPlayer;
    expect(() => sanitizePlayer(player, { index: 0, section: "bench" })).toThrow(
      "roster bench[0].isBenchEligible must be a boolean",
    );
  });

  it("throws when isPitcherEligible is not a boolean", () => {
    const player = {
      ...makePlayer(),
      isPitcherEligible: 1,
    } as unknown as TeamPlayer;
    expect(() => sanitizePlayer(player, { index: 0, section: "lineup" })).toThrow(
      "roster lineup[0].isPitcherEligible must be a boolean",
    );
  });

  it("throws when jerseyNumber is not finite number or null", () => {
    const player = {
      ...makePlayer(),
      jerseyNumber: "12",
    } as unknown as TeamPlayer;
    expect(() => sanitizePlayer(player, { index: 0, section: "lineup" })).toThrow(
      "roster lineup[0].jerseyNumber must be a finite number or null",
    );
  });

  it("throws when pitchingRole is an unrecognised value", () => {
    const player = {
      ...makePlayer({ role: "pitcher" }),
      pitchingRole: "closer",
    } as unknown as TeamPitcherPlayer;
    expect(() => sanitizePlayer(player, { index: 0, section: "pitchers" })).toThrow(
      'roster pitchers[0].pitchingRole must be "SP", "RP", "SP/RP", or undefined',
    );
  });

  it('accepts pitchingRole "SP"', () => {
    const player = makePlayer({ role: "pitcher", pitchingRole: "SP" });
    const result = sanitizePlayer(player, { index: 0, section: "pitchers" });
    if (result.role !== "pitcher") throw new Error("Expected pitcher");
    expect(result.pitchingRole).toBe("SP");
  });

  it('accepts pitchingRole "RP"', () => {
    const player = makePlayer({ role: "pitcher", pitchingRole: "RP" });
    const result = sanitizePlayer(player, { index: 0, section: "pitchers" });
    if (result.role !== "pitcher") throw new Error("Expected pitcher");
    expect(result.pitchingRole).toBe("RP");
  });

  it('accepts pitchingRole "SP/RP"', () => {
    const player = makePlayer({ role: "pitcher", pitchingRole: "SP/RP" });
    const result = sanitizePlayer(player, { index: 0, section: "pitchers" });
    if (result.role !== "pitcher") throw new Error("Expected pitcher");
    expect(result.pitchingRole).toBe("SP/RP");
  });

  it("accepts pitchingRole undefined", () => {
    const player = makePlayer({ role: "pitcher", pitchingRole: undefined });
    const result = sanitizePlayer(player, { index: 0, section: "pitchers" });
    if (result.role !== "pitcher") throw new Error("Expected pitcher");
    expect(result.pitchingRole).toBeUndefined();
  });
});

describe("buildRoster", () => {
  it("returns roster with schemaVersion", () => {
    const result = buildRoster({ lineup: [makePlayer()] });
    expect(result.schemaVersion).toBe(ROSTER_SCHEMA_VERSION);
  });

  it("throws when lineup is empty", () => {
    expect(() => buildRoster({ lineup: [] })).toThrow("roster.lineup must have at least 1 player");
  });

  it("throws when lineup is not an array", () => {
    // @ts-expect-error testing invalid input
    expect(() => buildRoster({ lineup: null })).toThrow(
      "roster.lineup must have at least 1 player",
    );
  });

  it("sanitizes all players in lineup", () => {
    const result = buildRoster({
      lineup: [makePlayer({ name: "  Alice  " }), makePlayer({ name: "Bob" })],
    });
    expect(result.lineup[0].name).toBe("Alice");
    expect(result.lineup[1].name).toBe("Bob");
  });

  it("defaults bench and pitchers to empty when omitted", () => {
    const result = buildRoster({ lineup: [makePlayer()] });
    expect(result.bench).toEqual([]);
    expect(result.pitchers).toEqual([]);
  });

  it("sanitizes bench players", () => {
    const result = buildRoster({
      lineup: [makePlayer()],
      bench: [makePlayer({ batting: { contact: 150, power: 25, speed: 25, stamina: 50 } })],
    });
    const bench0 = (result.bench ?? [])[0];
    if (!bench0 || bench0.role !== "batter") throw new Error("Expected batter bench player");
    expect(bench0.batting.contact).toBe(100);
  });

  it("sanitizes pitchers", () => {
    const result = buildRoster({
      lineup: [makePlayer()],
      pitchers: [
        makePlayer({
          role: "pitcher",
          pitching: { velocity: 60, control: 50, movement: 50, stamina: 60 },
        }),
      ],
    });
    expect(result.pitchers.length).toBe(1);
    expect(result.pitchers[0].role).toBe("pitcher");
  });
});

describe("validatePlayerStatCaps — exported constants", () => {
  it("HITTER_STAT_CAP is 180", () => expect(HITTER_STAT_CAP).toBe(180));
  it("PITCHER_STAT_CAP is 160", () => expect(PITCHER_STAT_CAP).toBe(160));
});

describe("validatePlayerStatCaps", () => {
  it("does not throw when batting total equals the cap exactly (150)", () => {
    const player = makePlayer({ batting: { contact: 50, power: 50, speed: 50, stamina: 50 } });
    expect(() => validatePlayerStatCaps(player, { section: "player", index: 0 })).not.toThrow();
  });

  it("does not throw when batting total is under the cap", () => {
    const player = makePlayer({ batting: { contact: 40, power: 50, speed: 50, stamina: 50 } });
    expect(() => validatePlayerStatCaps(player, { section: "player", index: 0 })).not.toThrow();
  });

  it("throws with a clear message when batting total > 150 (non-pitcher role)", () => {
    const player = makePlayer({ batting: { contact: 60, power: 50, speed: 50, stamina: 50 } }); // 160
    expect(() => validatePlayerStatCaps(player, { section: "player", index: 0 })).toThrow(
      /stat cap/i,
    );
    expect(() => validatePlayerStatCaps(player, { section: "player", index: 3 })).toThrow(
      "roster player[3]",
    );
  });

  it("lets a light glove pay for a bigger bat", () => {
    const batting = { contact: 60, power: 50, speed: 50, stamina: 50 };
    const check = (fielding: number) => () =>
      validatePlayerStatCaps(makePlayer({ batting: { ...batting, fielding } }), {
        section: "player",
        index: 0,
      });
    expect(check(40)).not.toThrow();
    expect(check(42)).toThrow(/stat cap/i);
  });

  it("does not throw for a pitcher with batting total > 150 (pitchers are exempt)", () => {
    const player = makePlayer({
      role: "pitcher",
      pitching: { velocity: 60, control: 50, movement: 50, stamina: 60 },
    });
    expect(() => validatePlayerStatCaps(player, { section: "player", index: 0 })).not.toThrow();
  });

  it("does not throw when pitching total equals the cap exactly (160)", () => {
    const player = makePlayer({
      role: "pitcher",
      pitching: { velocity: 60, control: 50, movement: 50, stamina: 60 }, // 160
    });
    expect(() => validatePlayerStatCaps(player, { section: "player", index: 0 })).not.toThrow();
  });

  it("throws with a clear message when pitching total > 160 (pitcher role)", () => {
    const player = makePlayer({
      role: "pitcher",
      pitching: { velocity: 70, control: 50, movement: 50, stamina: 60 }, // 170 > 160
    });
    expect(() => validatePlayerStatCaps(player, { section: "player", index: 0 })).toThrow(
      /stat cap/i,
    );
    expect(() => validatePlayerStatCaps(player, { section: "player", index: 5 })).toThrow(
      "roster player[5]",
    );
  });

  it("does not throw when pitching is absent (no pitcher cap check)", () => {
    const player = makePlayer({
      role: "pitcher",
      pitching: { velocity: 60, control: 50, movement: 50, stamina: 60 },
    });
    expect(() => validatePlayerStatCaps(player, { section: "player", index: 0 })).not.toThrow();
  });
});

describe("sanitizePlayer — stat cap enforcement (clamp + cap integration)", () => {
  it("throws when batting total exceeds cap even after clamping", () => {
    // {100, 0, 55} — all within [0,100], total=155 > 150
    const player = makePlayer({ batting: { contact: 100, power: 0, speed: 55, stamina: 50 } });
    expect(() => sanitizePlayer(player, { index: 0 })).toThrow(/stat cap/i);
  });

  it("does not throw when clamping brings total exactly to the cap", () => {
    // {150, -5, 50} → clamps to {100, 0, 50} = 150 ✓
    const player = makePlayer({ batting: { contact: 150, power: -5, speed: 50, stamina: 50 } });
    expect(() => sanitizePlayer(player, { index: 0 })).not.toThrow();
  });

  it("throws when pitching total exceeds cap after clamping (pitcher role)", () => {
    // {100, 0, 65} — all within [0,100], total=165 > 160
    const player = makePlayer({
      role: "pitcher",
      pitching: { velocity: 100, control: 0, movement: 65, stamina: 60 },
    });
    expect(() => sanitizePlayer(player, { index: 0 })).toThrow(/stat cap/i);
  });

  it("does not throw when pitching total is exactly at cap after clamping", () => {
    // {200, -10, 60} → clamps to {100, 0, 60} = 160 ✓
    const player = makePlayer({
      role: "pitcher",
      pitching: { velocity: 200, control: -10, movement: 60, stamina: 60 },
    });
    expect(() => sanitizePlayer(player, { index: 0 })).not.toThrow();
  });
});

describe("fielding ratings", () => {
  const unrated = makePlayer();
  const rated = makePlayer({
    batting: { contact: 50, power: 50, speed: 50, stamina: 50, fielding: 71 },
  });

  it("stays absent on a saved player until someone sets it, so old fingerprints hold", () => {
    const saved = sanitizePlayer(unrated, { index: 0 });
    expect(saved.batting).not.toHaveProperty("fielding");
    expect(saved.fingerprint).toBe(buildPlayerSig(unrated));
    expect(clampPlayerStats(unrated).batting).not.toHaveProperty("fielding");
  });

  it("is kept and clamped once it is set", () => {
    expect(sanitizePlayer(rated, { index: 0 }).batting?.fielding).toBe(71);
    const wild = makePlayer({ batting: { ...rated.batting, fielding: 400 } });
    expect(sanitizePlayer(wild, { index: 0 }).batting?.fielding).toBe(100);
    const junk = makePlayer({ batting: { ...rated.batting, fielding: NaN } });
    expect(sanitizePlayer(junk, { index: 0 }).batting).not.toHaveProperty("fielding");
  });

  it("a new player keeps the estimate the editor showed when they get a permanent ID", () => {
    const fresh = makePlayer({ id: "ep_123_1" });
    const saved = sanitizePlayer(fresh, { index: 0 });
    expect(saved.id).not.toBe("ep_123_1");
    expect(saved.batting?.fielding).toBe(estimatedFielding("ep_123_1"));
  });

  it("pinning works for pitchers and never overrides a set rating", () => {
    const pitcher = makePlayer({ role: "pitcher" });
    expect(pinFielding(pitcher).pitching?.fielding).toBe(estimatedFielding("p1"));
    expect(pinFielding(rated).batting?.fielding).toBe(71);
  });
});

describe("requireTeamColors", () => {
  it("returns clean colors and refuses anything else", () => {
    expect(requireTeamColors({ primary: "#0B2A5B", secondary: "#C8102E" })).toEqual({
      primary: "#0b2a5b",
      secondary: "#c8102e",
    });
    expect(() => requireTeamColors({ primary: "navy", secondary: "#c8102e" })).toThrow(
      "Team colors",
    );
  });
});
