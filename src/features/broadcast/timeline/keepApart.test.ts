import { DUGOUT, dugoutCentre, offsetPoint } from "@blipit/scene3d/renderer/ballpark/layout";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { expect, it, vi } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { filmGame } from "../regressions/games.testHelper";
import { isBelow } from "./dugoutWay";
import { spotAt } from "./keepApart";

vi.setConfig({ testTimeout: 300_000 });

const SEEDS = [42, 7, 3, 8, 11];
const BREAKS = ["half_break", "stretch", "welcome"];
/** People closer than this, middle to middle, are inside each other. */
const INSIDE = 0.6;
/** Metres from middle to middle at which two bodies are plainly in one place. */
const SAME_SPOT = 0.3;

const isBreak = (script: PlayScript): boolean =>
  script.cues.some((cue) => cue.kind === "booth" && BREAKS.includes(cue.beat));
/** When the pitcher starts the first delivery that counts. */
const pitchAt = ({ actors, duration }: PlayScript): number =>
  actors
    .find(({ role }) => role === "P")
    ?.segments.filter(({ motion }) => /^pitch_(windup|stretch)/.test(motion))
    .pop()?.t0 ?? duration;

/** Metres between two people. Behind the wall of the dugout they are in nobody's way. */
const apart = (a: ActorTrack, b: ActorTrack, t: number): number => {
  const [p, q] = [spotAt(a.path, t), spotAt(b.path, t)];
  if (a.team !== null && a.team === b.team && isBelow(p, a.team) && isBelow(q, a.team))
    return Infinity;
  return Math.hypot(p[0] - q[0], p[1] - q[1]);
};

it.each(SEEDS)("lets nobody walk or stand inside anybody else between innings, seed %i", (seed) => {
  const wrong: string[] = [];
  let breaks = 0;
  for (const script of filmGame(seed).filter(isBreak)) {
    breaks += 1;
    const until = pitchAt(script);
    script.actors.forEach((a, i) =>
      script.actors.slice(i + 1).forEach((b) => {
        for (let t = 0; t < until; t += 0.1) {
          if ([a, b].some(({ visible }) => t < visible[0] || t >= visible[1])) continue;
          const metres = apart(a, b, t);
          if (metres >= INSIDE) continue;
          wrong.push(
            `#${script.event.seq} ${a.role} ${b.role} ${t.toFixed(1)}: ${metres.toFixed(2)}`,
          );
          break;
        }
      }),
    );
  }
  expect(breaks).toBeGreaterThan(15);
  expect(wrong).toEqual([]);
});

it.each([42, 3, 11])("has people go round each other in every play of a game, seed %i", (seed) => {
  const stuck: string[] = [];
  const brushes: string[] = [];
  // Teammates hug after the last play, and hop about together.
  for (const { actors, event, duration } of filmGame(seed).slice(0, -1)) {
    const people = actors.filter(({ role }) => !role.startsWith("mate_"));
    people.forEach((a, i) =>
      people.slice(i + 1).forEach((b) => {
        // Seats on the bench are closer together than that.
        if (a.role.startsWith("bench_") && b.role.startsWith("bench_")) return;
        let seconds = 0;
        const from = Math.max(a.visible[0], b.visible[0], 0);
        const to = Math.min(a.visible[1], b.visible[1], duration);
        for (let t = from; t < to; t += 0.1) {
          if (apart(a, b, t) < SAME_SPOT) seconds += 0.1;
        }
        const what = `#${event.seq} ${a.role} and ${b.role}, ${seconds.toFixed(1)} s`;
        if (seconds > 0) brushes.push(what);
        if (seconds > 0.55) stuck.push(what);
      }),
    );
  }
  // Nobody ever stands in a teammate. Two people on the run may brush past each other, rarely.
  expect(stuck).toEqual([]);
  expect(brushes.length, brushes.join("; ")).toBeLessThanOrEqual(2);
});

it.each([42, 3])("sends nobody through the dugout rail, seed %i", (seed) => {
  const rails = ([0, 1] as const).map((team) => {
    const middle = dugoutCentre(team);
    const half = DUGOUT.length / 2 - 2.6;
    return Array.from({ length: 13 }, (_, i) =>
      offsetPoint(middle - half + (i / 12) * 2 * half, DUGOUT.front),
    );
  });
  const side = (a: readonly number[], b: readonly number[], p: readonly number[]): number =>
    Math.sign((b[0] - a[0]) * (p[1] - a[1]) - (b[1] - a[1]) * (p[0] - a[0]));
  const wrong = new Set<string>();
  // The last play of the game ends in the handshakes and the walk home, which go their own way.
  for (const script of filmGame(seed).slice(0, -1))
    for (const { role, path, visible } of script.actors)
      for (let i = 1; i < path.length; i += 1) {
        const [p, q] = [path[i - 1].at, path[i].at];
        if (path[i].t > visible[1] || Math.abs(p[0]) < 15) continue;
        for (const rail of rails)
          for (let k = 1; k < rail.length; k += 1)
            if (
              side(rail[k - 1], rail[k], p) !== side(rail[k - 1], rail[k], q) &&
              side(p, q, rail[k - 1]) !== side(p, q, rail[k])
            )
              wrong.add(`#${script.event.seq} ${role} at ${path[i].t.toFixed(1)}`);
      }
  expect([...wrong]).toEqual([]);
});

it.each([42, 7])(
  "walks nobody back to the dugout through the next hitter, seed %i",
  async (seed) => {
    const wrong: string[] = [];
    let walks = 0;
    // In some games hardly anybody walks back while the next hitter is on deck.
    for (let game = seed; walks <= 5 && game < seed + 5; game++) {
      await takeTurn();
      for (const { actors, event, revealAt, duration } of filmGame(game).slice(0, -1)) {
        const deck = actors.find(({ role }) => role === "on_deck");
        for (const one of actors.filter(({ role }) => /^(batter|runner_)/.test(role))) {
          if (!deck || deck.visible[1] <= 0 || one.visible[1] >= duration) continue;
          walks += 1;
          for (let t = revealAt; t < one.visible[1]; t += 0.05) {
            const [p, q] = [spotAt(one.path, t), spotAt(deck.path, t)];
            const metres = Math.hypot(p[0] - q[0], p[1] - q[1]);
            if (metres < INSIDE) wrong.push(`#${event.seq} ${one.role} ${t.toFixed(1)}`);
          }
        }
      }
    }
    expect(walks).toBeGreaterThan(5);
    expect(wrong).toEqual([]);
  },
  600_000,
);
