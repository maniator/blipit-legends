import { describe, expect, it } from "vitest";

import { FIRST_FACES, PLAYER_FACES } from "./faces";
import { type LookWearer, parseLook, playerLooks } from "./looks";

const hitter = (i: number, extra: Partial<LookWearer> = {}): LookWearer => ({
  id: `pl_hitter_${i}`,
  position: "SS",
  batting: { contact: 60, power: 60, speed: 60, stamina: 60 },
  ...extra,
});
const pitcher = (i: number, extra: Partial<LookWearer> = {}): LookWearer => ({
  id: `pl_pitcher_${i}`,
  position: "SP",
  pitching: { velocity: 60, control: 60, movement: 60, stamina: 60 },
  ...extra,
});
const many = (make: (i: number) => LookWearer, count: number) =>
  Array.from({ length: count }, (_, i) => make(i));
const team = { hitters: many(hitter, 13), pitchers: many(pitcher, 7) };
const facesOf = (looks: ReturnType<typeof playerLooks>) => [...looks.values()].map((l) => l.face);
/** The team with the looks it was given, as it is read back later. */
const saved = (teamId = "ct_a") => {
  const looks = playerLooks(teamId, team);
  const withLook = (player: LookWearer) => ({ ...player, look: looks.get(player.id) });
  return { looks, hitters: team.hitters.map(withLook), pitchers: team.pitchers.map(withLook) };
};

/** Worked out by the game as it was with twenty faces (cabaaff0). Never record it again. */
const WITH_TWENTY_FACES = [
  ["pl_hitter_0", "business-male-03", 1],
  ["pl_hitter_1", "police-male-07", 1],
  ["pl_hitter_10", "male-adult-10", 1],
  ["pl_hitter_11", "business-male-06", 1],
  ["pl_hitter_12", "male-adult-12", 1],
  ["pl_hitter_2", "male-adult-01", 1],
  ["pl_hitter_3", "sports-male-04", 1],
  ["pl_hitter_4", "male-adult-20", 1],
  ["pl_hitter_5", "male-adult-08", 1],
  ["pl_hitter_6", "military-male-06", 1],
  ["pl_hitter_7", "business-male-05", 1],
  ["pl_hitter_8", "construction-male-08", 0.55],
  ["pl_hitter_9", "sports-male-01", 1],
  ["pl_pitcher_0", "police-male-01", 0.7],
  ["pl_pitcher_1", "male-adult-11", 1],
  ["pl_pitcher_2", "male-adult-16", 1],
  ["pl_pitcher_3", "sports-male-02", 1],
  ["pl_pitcher_4", "male-adult-07", 1],
  ["pl_pitcher_5", "medical-male-02", 1],
  ["pl_pitcher_6", "business-male-02", 1],
] as const;

describe("playerLooks", () => {
  it("gives everybody a complete look with a face of their own", () => {
    for (let n = 0; n < 40; n++) {
      const looks = playerLooks(`ct_${n}`, team);
      expect(looks.size).toBe(20);
      expect(new Set(facesOf(looks)).size).toBe(20);
      for (const look of looks.values()) expect(parseLook(look)).toEqual(look);
    }
  });

  it("has no twins on a team of 26, and no man twice with another beard", () => {
    const full = { hitters: many(hitter, 13), pitchers: many(pitcher, 13) };
    for (let n = 0; n < 200; n++) {
      const faces = facesOf(playerLooks(`ct_${n}`, full));
      expect(new Set(faces).size).toBe(26);
      const doubles = PLAYER_FACES.filter(({ double }) => double && faces.includes(double));
      expect(doubles.filter(({ face }) => faces.includes(face))).toEqual([]);
    }
  });

  it("gives new players every face there is", () => {
    const seen = new Set<string>();
    for (let n = 0; n < 40; n++)
      facesOf(playerLooks(`ct_${n}`, team)).forEach((face) => seen.add(face));
    expect([...seen].sort()).toEqual(PLAYER_FACES.map(({ face }) => face).sort());
  });

  it("gives players from before looks were saved the face they always had", () => {
    const looks = playerLooks("ct_known", team, { seenBefore: true });
    const now = WITH_TWENTY_FACES.map(([id]) => [id, looks.get(id)!.face, looks.get(id)!.tint]);
    expect(now).toEqual(WITH_TWENTY_FACES);
  });

  it("gives the same looks in whatever order the hitters are listed", () => {
    const { looks } = saved();
    expect(playerLooks("ct_a", { ...team, hitters: [...team.hitters].reverse() })).toEqual(looks);
  });

  it("keeps every saved look after a trade, better ratings and a new position", () => {
    const { looks, hitters, pitchers } = saved();
    const changed = hitters.slice(3).map((player) => ({
      ...player,
      position: "1B",
      batting: { contact: 20, power: 100, speed: 10, stamina: 90 },
    }));
    const after = playerLooks("ct_other", {
      hitters: [...many((i) => hitter(100 + i), 3), ...changed],
      pitchers,
    });
    for (const { id } of [...changed, ...pitchers]) expect(after.get(id)).toEqual(looks.get(id));
  });

  it("gives a new player a face that no teammate has", () => {
    const { hitters, pitchers } = saved();
    for (let n = 0; n < 30; n++) {
      const looks = playerLooks("ct_a", {
        hitters: [...hitters.slice(1), hitter(200 + n)],
        pitchers,
      });
      expect(new Set(facesOf(looks)).size).toBe(20);
    }
  });

  it("lets a newcomer keep a face that a teammate has too", () => {
    const { looks, hitters, pitchers } = saved();
    const twin = hitter(300, { look: looks.get("pl_hitter_0") });
    const after = playerLooks("ct_a", { hitters: [...hitters, twin], pitchers });
    expect(after.get(twin.id)!.face).toBe(after.get("pl_hitter_0")!.face);
  });

  it("shares the faces of relievers first once there are too few", () => {
    const { length } = PLAYER_FACES;
    for (let n = 0; n < 30; n++) {
      const looks = playerLooks(`ct_${n}`, {
        hitters: many(hitter, length - 4),
        pitchers: many(pitcher, 8),
      });
      const often = (id: string) =>
        facesOf(looks).filter((face) => face === looks.get(id)!.face).length;
      expect(Math.max(...[...looks.keys()].map(often))).toBeLessThanOrEqual(2);
    }
  });

  it("never gives a starting pitcher the face of a hitter while relievers can share", () => {
    const pitchers = many((i) => pitcher(i, { pitchingRole: i < 5 ? "SP" : "RP" }), 10);
    for (let n = 0; n < 40; n++) {
      const looks = playerLooks(`ct_${n}`, { hitters: many(hitter, 13), pitchers });
      const relievers = pitchers.slice(5).map(({ id }) => looks.get(id)!);
      const others = [...looks.values()].filter((look) => !relievers.includes(look));
      expect(new Set(others.map(({ face }) => face)).size).toBe(18);
    }
  });

  it("gives a player listed twice one look", () => {
    const twice = { hitters: [hitter(1), hitter(1)], pitchers: [] };
    expect(playerLooks("ct_a", twice).size).toBe(1);
  });
});

describe("the list of faces", () => {
  it("keeps every name that players are saved with", () => {
    // Add new names at the end. One that is gone or renamed gives its players somebody else's face.
    expect(PLAYER_FACES.map(({ face }) => face)).toEqual([
      "sports-male-01",
      "sports-male-02",
      "sports-male-04",
      "business-male-02",
      "business-male-03",
      "business-male-05",
      "business-male-06",
      "construction-male-08",
      "male-adult-01",
      "male-adult-07",
      "male-adult-08",
      "male-adult-10",
      "male-adult-11",
      "male-adult-12",
      "male-adult-16",
      "male-adult-20",
      "medical-male-02",
      "police-male-07",
      "police-male-01",
      "military-male-06",
      "business-male-01",
      "business-male-04",
      "male-adult-02",
      "male-adult-04",
      "male-adult-09",
      "male-adult-15",
      "military-male-04",
      "military-male-05",
      "pilot-male-02",
      "pilot-male-03",
      "police-male-06",
      "sports-male-03",
    ]);
    expect(FIRST_FACES).toEqual(PLAYER_FACES.slice(0, 20));
  });

  it("names doubles both ways", () => {
    for (const { face, double } of PLAYER_FACES)
      if (double) expect(PLAYER_FACES.find((one) => one.face === double)?.double).toBe(face);
  });
});

describe("parseLook", () => {
  const { looks } = saved();
  const look = looks.get("pl_hitter_0")!;

  it.each([
    undefined,
    null,
    "tall",
    [],
    {},
    { ...look, face: "nobody" },
    { ...look, height: "tall" },
    { ...look, bulk: NaN },
    { ...look, beard: undefined },
    { ...look, beard: { goatee: 1 } },
    { ...look, highSocks: 1 },
    { ...look, batColor: "red" },
    { ...look, shoeShade: "pink" },
    { ...look, battingGloveShade: undefined },
  ])("counts %o as none", (value) => {
    expect(parseLook(value)).toBeUndefined();
  });

  it("limits what a body can be and leaves out what it doesn't know", () => {
    const odd = { ...look, height: 900, bulk: -4, tint: 9, hat: "tall" };
    expect(parseLook(odd)).toEqual({ ...look, height: 215, bulk: -1, tint: 1.6 });
  });

  it("preserves an optional weight without changing older looks", () => {
    expect(parseLook(look)).toEqual(look);
    expect(parseLook({ ...look, weightKg: 92 })).toEqual({ ...look, weightKg: 92 });
    expect(parseLook({ ...look, heightForGame: true })).toEqual({ ...look, heightForGame: true });
    expect(parseLook({ ...look, weightKg: 900 })).toEqual({ ...look, weightKg: 180 });
    expect(parseLook({ ...look, weightKg: "heavy" })).toBeUndefined();
    expect(parseLook({ ...look, heightForGame: "yes" })).toBeUndefined();
  });
});
