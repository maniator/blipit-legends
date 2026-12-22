import type { PartSet } from "@blipit/scene3d/renderer/characters/assets";
import { BodyCheck, loadParts } from "@blipit/scene3d/renderer/characters/bodyCheck.testHelper";
import { clearanceAt, sampleActor } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { filmGame, isShown, segmentAt } from "./games.testHelper";

/** Naftali, 2026-12-22: "arms are glitching through legs and body? Same for gloves". */
vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

const WAYS = {
  // At rest nothing may show; a palm on a knee or an elbow on the shirt presses in a little.
  standing: { motions: /^(stand|idle_|bat_rest|field_ready|pitch_sign)/, most: 0.06 },
  // Hands rest on the thighs, and dugout fidgets bring them across the lap.
  sitting: { motions: /^sit_bench$/, most: 0.09 },
  batting: { motions: /^bat_(stance|swing|take|walk|step|loosen|recover)/, most: 0.04 },
  pitching: { motions: /^pitch_(windup|stretch|set|recover)/, most: 0.06 },
  walking: { motions: /^(walk|field_smooth|field_outs)/, most: 0.05 },
  fielding: { motions: /^field_(ground|backhand|tag|throw|catch|wall)/, most: 0.09 },
  catching: { motions: /^catcher_(receive|throw|crouch)/, most: 0.055 },
  // One hand goes over the thigh and shows its fingers between them.
  signs: { motions: /^catcher_signs$/, most: 0.02 },
  sliding: { motions: /^(slide_|field_dive|field_layout)/, most: 0.08 },
  // An arm that swings past the hip two and a half times a second may brush it.
  running: { motions: /^(run|jog)$/, most: 0.09 },
  // Letting go of the bat, a hand whips past the leg within a tenth of a second.
  leaving: { motions: /^(bat_drop_run|bat_bunt_run|runner_)/, most: 0.1 },
} as const;
type Way = keyof typeof WAYS;
const AT_BAT: ReadonlySet<Way> = new Set(["batting", "leaving"]);
/** Moments looked at for each way of moving and each hand. */
const MOMENTS = 60;
/** Share of them in which something may be deeper than 2 cm. */
const OFTEN: Record<Way, number> = {
  standing: 0.1,
  sitting: 0.2,
  batting: 0.1,
  pitching: 0.15,
  walking: 0.15,
  fielding: 0.1,
  catching: 0.15,
  signs: 0,
  sliding: 0.2,
  running: 0.2,
  leaving: 0.3,
};

interface Moment {
  script: PlayScript;
  track: ActorTrack;
  t: number;
}

describe("arms, hands and gloves stay out of their owner's body", () => {
  let scripts: PlayScript[];
  let parts: PartSet;
  beforeAll(async () => {
    parts = await loadParts();
    scripts = [...filmGame(42), ...filmGame(7)];
  });
  afterAll(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  const momentsOf = (way: Way, hand: "L" | "R"): Moment[] => {
    const all = scripts.flatMap((script) =>
      script.actors.flatMap((track) =>
        track.segments
          .filter(({ motion }) => WAYS[way].motions.test(motion))
          .filter(({ params }) => hand === (AT_BAT.has(way) ? params.side : track.throws))
          .flatMap(({ t0, t1 }) => {
            const until = Math.min(t1, script.duration, track.visible[1]);
            return Array.from({ length: 12 }, (_, i) => (i + 0.5) / 12)
              .map((k) => ({ script, track, t: t0 + (until - t0) * k }))
              .filter(({ t }) => until > t0 && isShown(track, t));
          }),
      ),
    );
    const step = Math.max(1, all.length / MOMENTS);
    return Array.from(
      { length: Math.min(MOMENTS, all.length) },
      (_, i) => all[Math.floor(i * step)],
    );
  };

  const cases = (Object.keys(WAYS) as Way[]).flatMap((way) =>
    // Nobody catches left-handed.
    (way === "catching" || way === "signs" ? (["R"] as const) : (["R", "L"] as const)).map(
      (hand) => ({ way, hand }),
    ),
  );
  it.each(cases)("$way, $hand-handed", async ({ way, hand }) => {
    const check = new BodyCheck(parts);
    const moments = momentsOf(way, hand);
    // These games may have no left-handed slide; the right-handed ones always show.
    if (way !== "sliding" || hand === "R") expect(moments.length).toBeGreaterThan(3);
    const deep: string[] = [];
    let noticeable = 0;
    for (const { script, track, t } of moments) {
      await takeTurn();
      const { pose, onBall } = sampleActor(track, t);
      const wearing = { glove: track.equipment.glove, throws: track.throws, onBall };
      const inside = check.look(pose, track.physique, wearing);
      if (inside.some(({ depth }) => depth > 0.02)) noticeable++;
      for (const { what, side, depth } of inside)
        if (depth > WAYS[way].most)
          deep.push(
            `#${script.event.seq} ${track.role} ${segmentAt(track, t).motion} ${what} ${side} ` +
              `${(depth * 100).toFixed(1)} cm at ${t.toFixed(2)}`,
          );
    }
    expect(deep).toEqual([]);
    expect(noticeable / Math.max(1, moments.length)).toBeLessThanOrEqual(OFTEN[way]);
  });
});

/** Metres by which the correction may change its pace from one picture to the next. */
const JOLT = 0.05;
const FRAME = 1 / 60;

it("moves the arms aside without a jump", async () => {
  const jolts: string[] = [];
  let corrected = 0;
  for (const script of filmGame(42).filter((_, i) => i % 40 === 0)) {
    for (const track of script.actors) {
      await takeTurn();
      const past = { handL: [] as number[][], handR: [] as number[][] };
      const until = Math.min(script.duration, track.visible[1]);
      for (let t = track.visible[0]; t < until; t += FRAME) {
        const shift = clearanceAt(track, t);
        for (const hand of ["handL", "handR"] as const) {
          const from = hand === "handL" ? 0 : 3;
          const now = [shift[from], shift[from + 1], shift[from + 2]];
          if (Math.hypot(...now) > 0.02) corrected++;
          const [a, b] = past[hand];
          const leap = b ? Math.hypot(...now.map((v, k) => v - 2 * b[k] + a[k])) : 0;
          if (leap > JOLT)
            jolts.push(
              `#${script.event.seq} ${track.role} ${hand} ${leap.toFixed(3)} at ${t.toFixed(2)}`,
            );
          past[hand] = b ? [b, now] : [...past[hand], now];
        }
      }
    }
  }
  expect(corrected).toBeGreaterThan(1000);
  expect(jolts).toEqual([]);
});
