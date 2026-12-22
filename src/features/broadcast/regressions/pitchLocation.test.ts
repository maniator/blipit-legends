import { pitchPoint } from "@blipit/scene3d/field/strikeZone";
import { sampleBall } from "@blipit/scene3d/timeline/sampling";
import type { BallSegment } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";
import { beforeAll, expect, it } from "vitest";

import { distance, filmGame, label } from "./games.testHelper";

type Flight = Extract<BallSegment, { kind: "flight" }>;
interface Thrown {
  script: PlayScript;
  event: PitchEvent;
  pitch: Flight;
}

/** Just in front of the plate, where the bat meets the ball. */
const CONTACT_Z = -0.5;
/** Middle of a mitt that rests on the ground. */
const LOWEST_MITT = 0.16;

let thrown: Thrown[] = [];
beforeAll(() => {
  thrown = filmGame(42).flatMap((script): Thrown[] => {
    const { event } = script;
    if (event.kind !== "pitch" || event.outcome === "intentional_walk") return [];
    const pitch = script.ball.find(
      (s): s is Flight =>
        s.kind === "flight" && s.from[2] < -15 && s.from[2] > -18 && s.to[2] > CONTACT_Z - 0.01,
    );
    return pitch ? [{ script, event, pitch }] : [];
  });
}, 300_000);

/** When the ball goes past the contact plane. Nothing slows a pitch along the way. */
const crossingOf = ({ script, pitch }: Thrown) => {
  const share = (CONTACT_Z - pitch.from[2]) / (pitch.to[2] - pitch.from[2]);
  // A pitch that is hit ends there, and the next moment belongs to the batted ball.
  return sampleBall(script, pitch.t0 + (pitch.t1 - pitch.t0) * Math.min(share, 1) - 1e-5)!;
};

/** Asked: "Won't we see where the catcher catches the ball?" */
it("throws every pitch where the game says it went", () => {
  const problems: string[] = [];
  for (const play of thrown) {
    const { event, script } = play;
    expect(event.location, label(script, "location", 0)).not.toBeNull();
    const batter = script.actors.find((actor) => actor.role === "batter")!;
    const want = pitchPoint(event.location!, batter.physique.height, CONTACT_Z);
    const gap = distance(crossingOf(play), want);
    if (gap > 0.01) problems.push(`${label(script, event.outcome, 0)}: ${gap.toFixed(3)} m off`);
  }
  expect(thrown.length).toBeGreaterThan(150);
  expect(problems.slice(0, 12)).toEqual([]);
});

it("has the catcher's mitt where the pitch ends up", () => {
  const problems: string[] = [];
  let caught = 0;
  for (const { script, event, pitch } of thrown) {
    const held = script.ball.find((s) => s.kind === "held" && s.by === "C" && s.t0 >= pitch.t1);
    if (!held || held.t0 - pitch.t1 > 0.1) continue;
    caught++;
    const arrives = sampleBall(script, held.t0 - 1e-4)!;
    const gap = distance(sampleBall(script, held.t0 + 1e-3)!, arrives);
    if (gap > 0.05)
      problems.push(
        `${label(script, event.outcome, held.t0)}: ${gap.toFixed(2)} m from ${arrives.map((v) => v.toFixed(2))}`,
      );
  }
  expect(caught).toBeGreaterThan(80);
  expect(problems.slice(0, 12)).toEqual([]);
});

/** Reported: a curveball called a strike was picked up off the catcher's shoes. */
it("catches a called strike in the air, off the ground", () => {
  const low: string[] = [];
  let strikes = 0;
  for (const { script, event, pitch } of thrown) {
    if (event.outcome !== "called_strike") continue;
    strikes++;
    const next = script.ball[script.ball.indexOf(pitch) + 1];
    if (next?.kind !== "held" || pitch.to[1] < LOWEST_MITT)
      low.push(`${label(script, event.pitchType!, pitch.t1)}: ${pitch.to[1].toFixed(2)} m`);
  }
  expect(strikes).toBeGreaterThan(30);
  expect(low).toEqual([]);
});

it("never bends a pitch before it is down at the mitt or in the dirt", () => {
  const bent: string[] = [];
  for (const { script, event, pitch } of thrown) {
    const next = script.ball[script.ball.indexOf(pitch) + 1];
    if (next?.kind !== "flight" || event.contact || event.outcome === "foul") continue;
    if (pitch.to[1] > LOWEST_MITT + 0.001)
      bent.push(`${label(script, event.pitchType!, pitch.t1)}: ${pitch.to[1].toFixed(2)} m`);
  }
  expect(bent).toEqual([]);
});
