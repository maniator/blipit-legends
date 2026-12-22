import { onAir } from "@blipit/scene3d/renderer/cameras/CameraRig";
import type { ZoneFrame } from "@blipit/scene3d/renderer/zone/zoneShow";
import { touchesZone, zoneShow } from "@blipit/scene3d/renderer/zone/zoneShow";
import { sampleBall } from "@blipit/scene3d/timeline/sampling";
import { breakdownClip } from "@feat/broadcast/closePitch/breakdown";
import { closeLookOf } from "@feat/broadcast/closePitch/closeLook";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { beforeAll, expect, it } from "vitest";

import { isStrike } from "../../../../../packages/engine/src/physics/umpire";
import type { Filmed } from "./pitches.testHelper";
import { filmGame } from "./pitches.testHelper";

const filmed: Filmed[] = [];
beforeAll(async () => {
  for (const seed of [3, 4]) filmed.push(...(await filmGame(seed)));
}, 300_000);

const watching = { mode: "auto", calm: false } as const;
const live = (script: PlayScript, time: number): ZoneFrame => ({
  script,
  time,
  elapsed: time,
  replaying: false,
  rate: 1,
  look: closeLookOf(script.event),
});
const close = () => filmed.filter((one) => one.close);

/** The replay of a close pitch at `time`, as the director hands it to the scene. */
const replay = (script: PlayScript, time: number): ZoneFrame => {
  const { from, to, rate, zone } = breakdownClip(script, "realistic")!;
  const look = closeLookOf(script.event);
  return { script, time, elapsed: time - from, until: to, replaying: true, rate, zone, look };
};
const replayed = () => filmed.filter(({ script }) => breakdownClip(script, "realistic"));

it("marks every close pitch as what the engine says it was", () => {
  const kinds = new Set<unknown>();
  for (const { script, pitch, recorded } of close()) {
    const truth = isStrike(recorded.flight.spot) ? "strike" : "ball";
    kinds.add(truth);
    const there = { ...live(script, pitch.cross), until: pitch.cross, replaying: true, zone: true };
    expect(zoneShow(there, watching)!.verdict).toBe(truth);
    const later = zoneShow(live(script, script.revealAt + 0.3), watching);
    if (later) expect(later.verdict).toBe(truth);
  }
  expect(close().length).toBeGreaterThan(50);
  expect(kinds.size).toBe(2);
});

it("lets every strike touch the box and no ball", () => {
  // Where a pitch crosses is kept to a hundredth of half a zone.
  const ROUNDED = 0.005;
  const clear = filmed.filter(({ recorded: { flight } }) =>
    [flight.spot.x, flight.spot.y].every((v) => Math.abs(Math.abs(v) - 1) > ROUNDED),
  );
  expect(clear.length).toBeGreaterThan(400);
  for (const { pitch, recorded } of clear)
    expect(touchesZone(pitch)).toBe(isStrike(recorded.flight.spot));
});

it("shows nothing over the live picture until the call is made, and is gone by the cut", () => {
  let shown = 0;
  for (const { script } of filmed) {
    for (let time = 0; time < script.revealAt; time += 0.05)
      expect(zoneShow(live(script, time), watching)).toBeNull();
    for (let time = script.revealAt; time < script.duration; time += 0.05) {
      const show = zoneShow(live(script, time), watching);
      if (!show) continue;
      shown++;
      expect(onAir(script, time).shot.kind).toBe("center_field");
      expect(show.verdict).not.toBeNull();
    }
  }
  expect(shown).toBeGreaterThan(100);
});

it("looks at the big ones too when they are not shown again", () => {
  const big = replayed().filter(({ script }) => closeLookOf(script.event)!.about === "call");
  const looks = (shownAgain: boolean) =>
    big.filter(({ script }) =>
      zoneShow({ ...live(script, script.revealAt + 0.3), shownAgain }, watching),
    );
  expect(looks(false).length).toBeGreaterThan(big.length / 2);
  expect(looks(true)).toHaveLength(0);
});

it("looks at close pitches only, long enough to see, and comes and goes softly", () => {
  for (const { script, close: worthIt } of filmed) {
    const seen: number[] = [];
    for (let time = script.revealAt; time < script.duration; time += 0.02)
      seen.push(zoneShow(live(script, time), watching)?.opacity ?? 0);
    const times = seen.filter((opacity) => opacity > 0);
    if (!worthIt) expect(times).toHaveLength(0);
    if (!times.length) continue;
    expect(times.length * 0.02).toBeGreaterThan(0.7);
    expect(Math.max(...times)).toBe(1);
    seen.forEach((opacity, i) => expect(Math.abs(opacity - (seen[i - 1] ?? 0))).toBeLessThan(0.2));
  }
});

it("skips a look that a cut would turn into a flash", () => {
  const { script } = close().find((one) => zoneShow(live(one.script, one.script.revealAt + 0.3), watching))!; // prettier-ignore
  const cut = (after: number): PlayScript => ({
    ...script,
    shots: [
      ...script.shots.filter(({ t }) => t <= script.revealAt),
      { t: script.revealAt + after, kind: "player_close", subject: "batter" },
    ],
  });
  expect(zoneShow(live(cut(0.7), script.revealAt + 0.3), watching)).toBeNull();
  expect(zoneShow(live(cut(1), script.revealAt + 0.3), watching)).not.toBeNull();
  // Twice as fast leaves half of the time to look.
  const fast = { ...live(cut(1), script.revealAt + 0.3), rate: 2 };
  expect(zoneShow(fast, watching)).toBeNull();
});

it("belongs to the television cameras while they are directed", () => {
  const [{ script }] = close().filter((one) => zoneShow(live(one.script, one.script.revealAt + 0.3), watching)); // prettier-ignore
  const frame = live(script, script.revealAt + 0.3);
  // A viewer in a seat has no mode; the others picked a camera or fly their own.
  for (const mode of [null, "free", "center_field", "behind_plate"] as const)
    expect(zoneShow(frame, { mode, calm: false })).toBeNull();
  // Highlights and ordinary replays run without it.
  expect(zoneShow({ ...frame, until: script.duration }, watching)).toBeNull();
  expect(zoneShow({ ...frame, replaying: true }, watching)).toBeNull();
  const [again] = replayed();
  const zoned = replay(again.script, again.pitch.cross);
  expect(zoneShow(zoned, { mode: null, calm: false })).toBeNull();
  expect(zoneShow(zoned, { mode: "behind_plate", calm: false })).toBeNull();
});

it("draws the way of a replayed pitch exactly as far as the ball has come", () => {
  expect(replayed().length).toBeGreaterThan(5);
  for (const { script, pitch } of replayed()) {
    expect(zoneShow(replay(script, pitch.release - 0.05), watching)!.head).toBeNull();
    for (const k of [0.02, 0.3, 0.7, 0.99, 1]) {
      const time = pitch.release + (pitch.cross - pitch.release) * k;
      const { head, verdict } = zoneShow(replay(script, time), watching)!;
      const ball = sampleBall(script, time)!;
      pitch.at(head!).forEach((v, axis) => expect(v).toBeCloseTo(ball[axis], 5));
      // What it was is not told before it is there.
      expect(verdict === null).toBe(k < 1);
    }
  }
});

it("neither fades nor grows for viewers who asked for less motion", () => {
  const calm = { mode: "auto", calm: true } as const;
  const [{ script, pitch }] = replayed();
  const early = zoneShow(replay(script, pitch.release - 0.3), calm)!;
  expect(early).toMatchObject({ opacity: 1, head: null, verdict: null });
  expect(zoneShow(replay(script, pitch.cross - 0.1), calm)!.head).toBeNull();
  expect(zoneShow(replay(script, pitch.cross), calm)!.head).toBe(pitch.cross);
  const one = close().find(({ script: s }) => zoneShow(live(s, s.revealAt + 0.3), watching))!;
  expect(zoneShow(live(one.script, one.script.revealAt), calm)!.opacity).toBe(1);
});
