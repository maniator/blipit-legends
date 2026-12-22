import { FIRST } from "@blipit/scene3d/field/geometry";
import { CameraRig } from "@blipit/scene3d/renderer/cameras/CameraRig";
import { sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { PerspectiveCamera, Vector3 } from "three";
import { expect, it } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { distance, ending, filmGame, filmUntil, isShown, label } from "./games.testHelper";

/** Reported: empty dugouts, also behind a pinch hitter walking out. */
it("shows teammates in the dugout a pinch hitter comes out of", async () => {
  const scripts = await filmUntil(42, { wanted: ({ kind }) => kind === "pinch_hitter", count: 6 });
  const visits = scripts
    .filter(({ event }) => event.kind === "pinch_hitter")
    .flatMap((script) =>
      script.shots.filter(({ kind }) => kind === "dugout").map(({ t }) => ({ script, t })),
    );
  expect(visits.length).toBeGreaterThan(0);
  for (const { script, t } of visits) {
    const inside = script.actors.filter(
      ({ role, team, visible }) =>
        role.startsWith("bench_") &&
        team === script.event.battingTeam &&
        visible[0] <= t &&
        visible[1] > t + 0.5,
    );
    expect(inside.length, label(script, "dugout", t)).toBeGreaterThanOrEqual(5);
  }
}, 300_000);

/** Found in review: he got up out of a teammate who had already taken his seat. */
it.each([
  [42, "realistic", 24],
  [1, "realistic", 9],
  [1, "brisk", 9],
] as const)(
  "lets a pinch hitter out past everybody, games from %i, %s",
  async (seed, pacing, count) => {
    const wanted = ({ kind }: PlayEvent) => kind === "pinch_hitter";
    const scripts = await filmUntil(seed, { wanted, count }, pacing);
    const problems = new Set<string>();
    let seated = 0;
    for (const [i, script] of scripts.entries()) {
      const { event } = script;
      if (event.kind !== "pinch_hitter") continue;
      await takeTurn();
      const sat = scripts[i - 1]?.actors.some(
        ({ role, playerId }) => role.startsWith("bench_") && playerId === event.inId,
      );
      if (sat) seated++;
      const hitter = script.actors.find(({ playerId }) => playerId === event.inId)!;
      const others = script.actors.filter((track) => track !== hitter);
      for (let t = 0; t < script.duration; t += 0.1)
        for (const other of others)
          if (
            isShown(hitter, t) &&
            isShown(other, t) &&
            distance(sampleRoot(other, t).at, sampleRoot(hitter, t).at) < 0.45
          )
            problems.add(label(script, other.role, t));
    }
    if (count > 20) expect(seated).toBeGreaterThan(2);
    expect([...problems]).toEqual([]);
  },
  300_000,
);

/** Reported: a walked batter was never shown walking, and at Fast stopped 20 metres short. */
it.each(["realistic", "brisk", "fast"] as const)(
  "walks end at first base, %s",
  async (pacing) => {
    const walks = { wanted: ending("walk"), count: 3 };
    const ends = (await filmUntil(42, walks, pacing)).flatMap((script) => {
      const { event } = script;
      if (event.kind !== "pitch" || event.result !== "walk") return [];
      const batter = script.actors.find(({ role }) => role === "batter")!;
      return [distance(sampleRoot(batter, script.duration).at, FIRST)];
    });
    expect(ends.length).toBeGreaterThan(2);
    expect(Math.max(...ends)).toBeLessThan(3);
  },
  300_000,
);

/** Seconds a picture of a hit may go without anybody in it. The reported triple went 4.3. */
const DESERTED = 1.4;
const HEIGHTS = [0.9, 1.6];

/** Reported: only grass, wall and seats while a long hit is in the air. */
it.each([
  ["upright", 0.46],
  ["wide", 1.78],
])(
  "somebody is in the picture on every hit inside the park, %s",
  async (_, aspect) => {
    const camera = new PerspectiveCamera(30, aspect, 0.3, 900);
    const problems: string[] = [];
    let hits = 0;
    for (const script of filmGame(11)) {
      const { event } = script;
      if (event.kind !== "pitch" || event.outcome !== "in_play" || event.result === "homerun")
        continue;
      hits++;
      await takeTurn();
      const rig = new CameraRig(camera);
      const contact = script.cues.find((c) => c.kind === "sound" && c.sound.startsWith("bat_"))!.t;
      let since = contact;
      for (let time = contact; time < script.revealAt; time += 0.1) {
        rig.update({ script, time, replaying: false }, "auto", 0.1);
        camera.updateMatrixWorld();
        const seen = script.actors.some((actor) => {
          if (!isShown(actor, time)) return false;
          const [x, z] = sampleRoot(actor, time).at;
          return HEIGHTS.some((y) => {
            const at = new Vector3(x, y, z).project(camera);
            return Math.max(Math.abs(at.x), Math.abs(at.y)) < 1 && at.z < 1;
          });
        });
        if (seen) since = time;
        else if (time - since > DESERTED) {
          problems.push(label(script, event.result ?? "", time));
          break;
        }
      }
    }
    expect(hits).toBeGreaterThan(20);
    expect(problems).toEqual([]);
  },
  300_000,
);
