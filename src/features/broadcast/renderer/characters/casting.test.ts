import { describe, expect, it } from "vitest";

import { Casting } from "./casting";
import people from "./people.json";

const team = (name: string, size: number) =>
  Array.from({ length: size }, (_, i) => `${name}:player-${i}`);
const roster = (everyone: string[]) => ({ everyone, playing: everyone.slice(0, 9) });
const looks = (everyone: string[]) => {
  const casting = new Casting([roster(everyone)]);
  return new Map(everyone.map((id) => [id, casting.lookOf({ id, kind: "player" })]));
};

describe("casting", () => {
  it("never gives two teammates the same face", () => {
    for (let n = 0; n < 60; n++) {
      const faces = [...looks(team(`team-${n}`, 20)).values()].map((look) => look.face);
      expect(new Set(faces).size).toBe(faces.length);
    }
  });

  it("keeps a player's look whoever the opponent is and however the roster is listed", () => {
    const mine = team("Harbor", 17);
    const alone = looks(mine);
    const casting = new Casting([roster(team("Mesa", 17)), roster([...mine].reverse())]);
    for (const [id, look] of alone) expect(casting.lookOf({ id, kind: "player" })).toEqual(look);
  });

  it("changes few looks when one player joins", () => {
    let changed = 0;
    for (let n = 0; n < 40; n++) {
      const mine = team(`team-${n}`, 16);
      const [before, after] = [looks(mine), looks([...mine, `team-${n}:rookie`])];
      changed += mine.filter((id) => before.get(id)!.face !== after.get(id)!.face).length;
    }
    expect(changed / 40).toBeLessThan(3);
  });

  it("copes with more people than faces", () => {
    const faces = [...looks(team("Crowded", 50)).values()].map((look) => look.face);
    const most = Math.max(...faces.map((f) => faces.filter((g) => g === f).length));
    expect(most).toBe(Math.ceil(50 / people.filter((p) => !p.veteran).length));
  });

  it("grows beards on some, and never over a beard in the photo", () => {
    const all = Array.from({ length: 30 }, (_, n) => [...looks(team(`t${n}`, 15)).values()]).flat();
    const grown = all.filter(({ beard }) => beard.some((b) => b > 0));
    expect(grown.length / all.length).toBeGreaterThan(0.2);
    expect(grown.length / all.length).toBeLessThan(0.6);
    const own = new Set(people.filter((p) => p.bearded).map((p) => p.face));
    expect(grown.some(({ face }) => own.has(face))).toBe(false);
  });

  it("tells umpires apart too", () => {
    const casting = new Casting();
    const faces = ["ump_plate", "ump_first", "ump_third"].map(
      (role) => casting.lookOf({ id: `ump:${role}`, kind: "umpire" }).face,
    );
    expect(new Set(faces).size).toBe(3);
  });
});
