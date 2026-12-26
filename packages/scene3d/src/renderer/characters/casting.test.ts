import { FIRST_FACES, PLAYER_FACES, playerLooks } from "@blipit/league";
import { readFileSync } from "node:fs";
import path from "node:path";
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

/** Worked out by the game as it was with twenty faces (cabaaff0). Never record it again. */
const WITH_TWENTY_FACES = [
  ["Harbor:player-0", "sports-male-02", 1],
  ["Harbor:player-1", "male-adult-08", 1],
  ["Harbor:player-2", "male-adult-10", 0.8],
  ["Harbor:player-3", "sports-male-01", 1],
  ["Harbor:player-4", "police-male-01", 0.7],
  ["Harbor:player-5", "male-adult-20", 1],
  ["Harbor:player-6", "business-male-06", 1],
  ["Harbor:player-7", "military-male-06", 1.4],
  ["Harbor:player-8", "male-adult-16", 1],
  ["Harbor:player-9", "male-adult-12", 1],
  ["Harbor:player-10", "construction-male-08", 0.55],
  ["Harbor:player-11", "business-male-03", 1],
  ["Harbor:player-12", "male-adult-11", 1],
  ["Harbor:player-13", "sports-male-04", 1],
  ["Harbor:player-14", "police-male-07", 1],
  ["Harbor:player-15", "business-male-05", 1],
  ["Harbor:player-16", "male-adult-01", 1],
  ["Harbor:mate_1", "business-male-02", 1],
  ["Harbor:mate_2", "medical-male-02", 1],
  ["Harbor:mate_3", "male-adult-07", 0.72],
] as const;

describe("casting", () => {
  it("knows every face that the league gives to players, with the same beards", () => {
    const known = people.filter((p) => !p.veteran).map(({ face, bearded }) => [face, bearded]);
    const given = PLAYER_FACES.map(({ face, bearded = false }) => [face, bearded]);
    expect(given.sort()).toEqual(known.sort());
  });

  it("adds nobody who already sits in the stands", () => {
    // Some of the first twenty do, and have to stay. A new one would watch himself play.
    const cast = path.resolve(__dirname, "../../../scripts/ballpark/fans/cast.py");
    const fans = Array.from(
      readFileSync(cast, "utf8").matchAll(/name="([^"]+)"/g),
      ([, name]) => name,
    );
    expect(fans).toHaveLength(34);
    const added = PLAYER_FACES.slice(FIRST_FACES.length).map(({ face }) => face);
    expect(added.filter((face) => fans.includes(face))).toEqual([]);
  });

  it("shows saved looks as they are, and keeps teammates from getting those faces", () => {
    const everyone = team("Harbor", 12);
    const hitters = everyone.slice(0, 5).map((id) => ({ id, position: "C" }));
    const saved = Object.fromEntries(playerLooks("elsewhere", { hitters, pitchers: [] }));
    const casting = new Casting([{ ...roster(everyone), looks: saved }]);
    const all = everyone.map((id) => casting.lookOf({ id, kind: "player" }));
    hitters.forEach(({ id }, i) => {
      expect(all[i]).toMatchObject({ face: saved[id].face, tint: saved[id].tint });
      expect(all[i].kit).toMatchObject({ batColor: saved[id].batColor });
    });
    expect(new Set(all.map(({ face }) => face)).size).toBe(everyone.length);
  });

  it("shows people without a saved look with the face they had before there were more", () => {
    const casting = new Casting([roster(team("Harbor", 17))]);
    const now = WITH_TWENTY_FACES.map(([id]) => {
      const { face, tint } = casting.lookOf({ id, kind: "player" });
      return [id, face, tint];
    });
    expect(now).toEqual(WITH_TWENTY_FACES);
  });

  it("never gives two teammates the same face", () => {
    for (let n = 0; n < 60; n++) {
      const faces = [...looks(team(`team-${n}`, 26)).values()].map((look) => look.face);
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
