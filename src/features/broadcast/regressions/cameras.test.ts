import { distance, dugoutSpot } from "@blipit/scene3d/field/geometry";
import { designFor } from "@blipit/scene3d/renderer/ballpark/design";
import { MeshBuilder } from "@blipit/scene3d/renderer/ballpark/meshBuilder";
import { createScoreboard } from "@blipit/scene3d/renderer/ballpark/scoreboard";
import { CameraRig } from "@blipit/scene3d/renderer/cameras/CameraRig";
import { fovFor, frameShot } from "@blipit/scene3d/renderer/cameras/shots";
import type { TeamLook } from "@blipit/scene3d/renderer/types";
import { sampleBall, sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { Mesh } from "three";
import { MathUtils, PerspectiveCamera, Vector3 } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { beforeAll, expect, it } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { ending, filmGame, filmUntil, label } from "./games.testHelper";

const FRAME = 1 / 30;
/** Picture heights a second. The reported cameras whipped round at 19. */
const HURRIED = 2.6;
/** Change of that speed within one frame: a move that starts or stops dead. */
const ABRUPT = 0.9;
/** Times a second the lens may halve or double its angle. The snap back after a foul ball reached 7.4. */
const SNAP = 5.5;

/**
 * Reported: the cameras are a little too zippy, and later that the lens snapped back after foul
 * balls. Whole games, because the last fast one showed up once in 290 plays.
 */
it.each([
  ["upright", 0.46, 777],
  ["wide", 1.78, 11],
])(
  "no camera whips round and no lens snaps in a complete game, %s",
  async (_, aspect, seed) => {
    const camera = new PerspectiveCamera(30, aspect, 0.3, 900);
    const rig = new CameraRig(camera);
    const problems: string[] = [];
    for (const script of filmGame(seed)) {
      await takeTurn();
      script.shots.forEach((shot, i) => {
        const end = Math.min(script.shots[i + 1]?.t ?? Infinity, script.duration);
        let facing: Vector3 | null = null;
        let speed: number | null = null;
        let lens = 0;
        for (let time = shot.t; time < end; time += FRAME) {
          rig.update({ script, time, replaying: false }, "auto", FRAME);
          camera.updateMatrixWorld();
          const now = camera.getWorldDirection(new Vector3());
          if (facing) {
            const slide = (now.angleTo(facing) * 180) / Math.PI / camera.fov / FRAME;
            if (slide > HURRIED || (speed !== null && Math.abs(slide - speed) > ABRUPT))
              problems.push(`${label(script, shot.kind, time)}: ${slide.toFixed(1)}`);
            speed = slide;
            const zoom = Math.log2(lens / camera.fov) / FRAME;
            if (Math.abs(zoom) > SNAP)
              problems.push(`${label(script, shot.kind, time)}: lens ${zoom.toFixed(1)}`);
          }
          facing = now;
          lens = camera.fov;
        }
      });
    }
    expect(problems.slice(0, 10)).toEqual([]);
  },
  300_000,
);

const LOOKS = ["#1f4a37", "#6d2329"].map((primary, i) => ({
  primary,
  secondary: "#ffffff",
  home: i === 1,
  abbreviation: i ? "HOM" : "AWY",
})) as [TeamLook, TeamLook];

/** Reported: the scoreboard between innings was cut off in portrait mode. */
it.each([
  ["narrow phone", 360 / 740],
  ["phone", 390 / 844],
  ["upright tablet", 768 / 1024],
  ["desktop", 16 / 9],
  ["sideways phone", 844 / 390],
])("shows the whole scoreboard on a %s", (_, aspect) => {
  const board = createScoreboard({
    design: designFor("regression", LOOKS[1]),
    teams: LOOKS,
    builders: { painted: new MeshBuilder(), metal: new MeshBuilder() },
    brightness: 1,
    small: true,
  });
  // The big screen and the line score under it.
  const [screen, strip] = board.group.children.map((face) => (face as Mesh).geometry);
  const corners = mergeGeometries([screen, strip]).getAttribute("position");
  const framing = frameShot("scoreboard", {
    subject: null,
    subjectYaw: 0,
    person: false,
    ball: null,
    ballLive: false,
    focus: null,
    battingTeam: 0,
    upright: aspect < 0.85,
  });
  const { position, target } = framing;
  const metres = Math.hypot(...target.map((v, axis) => v - position[axis]));
  const camera = new PerspectiveCamera(fovFor(framing, metres, aspect), aspect, 0.3, 900);
  camera.position.set(...position);
  camera.lookAt(...target);
  camera.updateMatrixWorld();
  for (let i = 0; i < corners.count; i++) {
    const seen = new Vector3().fromBufferAttribute(corners, i).project(camera);
    expect(Math.max(Math.abs(seen.x), Math.abs(seen.y))).toBeLessThan(1);
    expect(seen.z).toBeLessThan(1);
  }
  board.dispose();
});

/** Games with a few home runs and dugout shots of both teams. */
let game: PlayScript[] = [];
beforeAll(async () => {
  game = await filmUntil(11, { wanted: ending("homerun"), count: 3 });
}, 300_000);

/** Reported: home run replays pointed at the sky, or at a part of the park without the ball. */
it.each([
  ["upright", 0.46],
  ["wide", 1.78],
])("follows the ball over the park in every home run replay, %s", (_, aspect) => {
  const camera = new PerspectiveCamera(30, aspect, 0.3, 900);
  const problems = new Set<string>();
  let homers = 0;
  for (const script of game) {
    const { event } = script;
    if (event.kind !== "pitch" || event.result !== "homerun") continue;
    homers++;
    const contact = script.cues.find((c) => c.kind === "sound" && c.sound.startsWith("bat_"))!.t;
    // Which replay camera is on the air depends on the play's number, so try them all.
    for (const seq of [0, 1, 2]) {
      const rig = new CameraRig(camera);
      const replay = { ...script, event: { ...event, seq } };
      for (let time = contact - 1; time < contact + 5; time += FRAME) {
        rig.update({ script: replay, time, replaying: true }, "auto", FRAME);
        camera.updateMatrixWorld();
        const name = label(script, `replay camera ${seq}`, contact);
        const tilt = MathUtils.radToDeg(Math.asin(camera.getWorldDirection(new Vector3()).y));
        const seat = script.ball.find((b) => b.kind === "dead" && b.t0 <= time && b.at[1] > 1);
        // Close on the fans who got it, there is no horizon in the picture but no sky either.
        const fans = seat?.kind === "dead" && new Vector3(...seat.at).project(camera);
        const onFans = fans && Math.hypot(fans.x, fans.y) < 0.7;
        if (tilt > camera.fov / 2 && !onFans) problems.add(`${name}: only sky`);
        const ball = time > contact && sampleBall(script, time);
        const seen = ball && new Vector3(...ball).project(camera);
        if (seen && Math.abs(seen.x) > 1) problems.add(`${name}: ball out of the side`);
      }
    }
  }
  expect(homers).toBeGreaterThan(0);
  expect([...problems]).toEqual([]);
});

/** Reported: empty dugouts. */
it("shows teammates in every dugout the camera looks into", () => {
  let visits = 0;
  for (const script of game) {
    for (const shot of script.shots.filter(({ kind }) => kind === "dugout")) {
      visits++;
      const inside = script.actors.filter(
        (track) =>
          // Those who run out to celebrate sit there until they go.
          /^(bench|mate)_/.test(track.role) &&
          track.team === script.event.battingTeam &&
          distance(sampleRoot(track, shot.t).at, dugoutSpot(track.team)) < 8 &&
          track.visible[0] <= shot.t &&
          track.visible[1] > shot.t + 0.5,
      );
      // Right after a home run most of them are still on the way back in.
      expect(inside.length, label(script, "dugout", shot.t)).toBeGreaterThanOrEqual(4);
    }
  }
  expect(visits).toBeGreaterThan(10);
});
