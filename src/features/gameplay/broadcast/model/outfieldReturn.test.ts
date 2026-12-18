import { expect, it } from "vitest";

import { assignments } from "./coverage";
import { distanceXZ } from "./field";
import { releasePoint } from "./fielding";
import { sampleBroadcastPlay } from "./movement";
import { broadcastElapsedAtProgress } from "./play";
import { event, game } from "./transitionFixtures.testHelpers";

it.each(["double", "triple"] as const)(
  "throws a %s back to one cutoff without adding a force",
  (kind) => {
    const base = event(game, game, { kind, contact: "deep" });
    const slots = new Set<string>();
    for (let pitchKey = 1; pitchKey <= 36; pitchKey++) {
      const play = { ...base, after: { ...base.after, pitchKey } };
      const saved = JSON.stringify(play);
      const [outfielder, cutoff] = assignments(play);
      slots.add(cutoff.player.slot!);
      expect(cutoff.player.id).not.toBe(outfielder.player.id);
      expect(cutoff.base).toBeUndefined();
      expect(cutoff.releaseAt).toBeUndefined();
      expect(cutoff.tag).toBeUndefined();
      const release = outfielder.releaseAt!;
      const age = (p: number) => broadcastElapsedAtProgress(6500, play, p) / 1000;
      const duration = age(cutoff.catchAt) - age(release);
      const from = releasePoint(outfielder);
      expect(age(release) - age(outfielder.catchAt)).toBeGreaterThan(0.56);
      expect(duration).toBeGreaterThan(1.45);
      expect(distanceXZ(from, cutoff.pocket) / duration).toBeLessThan(39);
      const at = (p: number) => sampleBroadcastPlay(play, p);
      const hands = (p: number) => at(p).players.filter((a) => a.hands?.holding);
      const waiting = at(outfielder.catchAt).players.find((a) => a.id === cutoff.player.id)!;
      expect(waiting.defense?.role).toBe("cutoff");
      expect(waiting.defense?.signal).toBeGreaterThan(0.85);
      expect(distanceXZ(waiting.position, cutoff.pocket)).toBeLessThan(0.6);
      expect(hands(outfielder.catchAt)).toMatchObject([
        { id: outfielder.player.id, hands: { holding: "glove" } },
      ]);
      expect(hands(release)).toMatchObject([
        { id: outfielder.player.id, hands: { holding: "throwing" } },
      ]);
      expect(at(release).ball).toEqual(from);
      const middle = (release + cutoff.catchAt) / 2;
      expect(hands(middle)).toHaveLength(0);
      const elevation = at(middle).ball[1] - (from[1] + cutoff.pocket[1]) / 2;
      expect(Math.abs(elevation - (9.81 * duration ** 2) / 8)).toBeLessThan(0.12);
      expect(at(cutoff.catchAt).ball).toEqual(cutoff.pocket);
      expect(hands(cutoff.catchAt)).toMatchObject([
        { id: cutoff.player.id, hands: { holding: "glove" } },
      ]);
      for (const p of [release, cutoff.catchAt]) {
        const start = at(p - 0.000001).ball,
          end = at(p + 0.000001).ball;
        expect(Math.hypot(...start.map((n, i) => n - end[i]))).toBeLessThan(0.003);
      }
      expect(JSON.stringify(play)).toEqual(saved);
    }
    expect([...slots].sort()).toEqual(["2B", "SS"]);
  },
);

it("keeps possession in the outfield if a walk-off ends it or the cutoff is missing", () => {
  const play = event(game, game, { kind: "double", contact: "line" });
  const short = play.before.players.filter((a) => a.slot !== "SS" && a.slot !== "2B");
  for (const sample of [
    { ...play, walkOff: true },
    { ...play, before: { ...play.before, players: short } },
  ]) {
    expect(assignments(sample)).toHaveLength(1);
    expect(assignments(sample)[0].releaseAt).toBeUndefined();
  }
});
