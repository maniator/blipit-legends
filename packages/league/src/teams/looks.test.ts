import { describe, expect, it } from "vitest";

import { PLAYER_FACES } from "./faces";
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

describe("playerLooks", () => {
  it("gives everybody a complete look with a face of their own", () => {
    for (let n = 0; n < 40; n++) {
      const looks = playerLooks(`ct_${n}`, team);
      expect(looks.size).toBe(20);
      expect(new Set(facesOf(looks)).size).toBe(20);
      for (const look of looks.values()) expect(parseLook(look)).toEqual(look);
    }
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
