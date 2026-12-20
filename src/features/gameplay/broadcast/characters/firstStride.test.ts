import { type SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { BASES, distanceXZ, INFIELD_HEIGHT } from "../model/field";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "../model/play";
import { runnerDestinations, runnerPose } from "../model/running";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { BROADCAST_REALISTIC_PACE_MS } from "../pacingConstants";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

function departure(kind: "double" | "walk" | "home-run" | "flyout") {
  const id = "p_fix_away_4";
  const play =
    kind === "home-run" || kind === "flyout"
      ? event(
          { ...game, baseLayout: [0, 0, 1], baseRunnerIds: [null, null, id] },
          { ...game, score: [kind === "home-run" ? 2 : 1, 0], outs: kind === "home-run" ? 0 : 1 },
          { kind, contact: "deep" },
        )
      : event(
          { ...game, baseLayout: [1, 0, 0], baseRunnerIds: [id, null, null] },
          kind === "double"
            ? { ...game, baseLayout: [0, 1, 1], baseRunnerIds: [null, "a0", id] }
            : { ...game, baseLayout: [1, 1, 0], baseRunnerIds: ["a0", id, null] },
          kind === "double" ? { kind, contact: "line" } : { kind, intentional: false },
        );
  const runner = play.before.players.find((p) => p.id === id)!;
  const destinations = runnerDestinations(play);
  const time = (p: number) => broadcastElapsedAtProgress(BROADCAST_REALISTIC_PACE_MS, play, p);
  const begin = time(kind === "flyout" ? 0.67 : 0.36);
  const at = (ms: number) =>
    runnerPose(
      play,
      runner,
      broadcastProgressAtElapsed(BROADCAST_REALISTIC_PACE_MS, play, begin + ms),
      destinations,
    );
  return { at, runner, duration: time(0.98) - begin };
}

it("accelerates from the lead without moving the intermediate turn or finish", () => {
  const { at, duration } = departure("double");
  const start = at(0).position;
  expect(distanceXZ(at(-65).position, start)).toBeLessThan(1e-6);
  let last = 0;
  for (let ms = 65; ms <= 325; ms += 65) {
    const speed = distanceXZ(at(ms - 65).position, at(ms).position) / 0.065;
    expect(speed).toBeGreaterThan(last + 0.4);
    last = speed;
  }
  const first = distanceXZ(start, BASES[2]);
  const turn = (duration * first) / (first + distanceXZ(BASES[2], BASES[3]));
  expect(distanceXZ(at(turn).position, BASES[2])).toBeLessThan(1e-6);
  expect(distanceXZ(at(duration).position, BASES[3])).toBeLessThan(1e-6);
});

it.each(["walk", "home-run", "flyout"] as const)(
  "plants the same traveling cleat after either mirrored shuffle on a %s",
  async (kind) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      for (const side of ["R", "L"] as const) {
        const { at, runner } = departure(kind);
        runner.handedness = side;
        const actor = factory.createCharacter(runner);
        const { group } = actor;
        const shoe = group.getObjectByName("Footwear") as SkinnedMesh;
        const point = new Vector3();
        const studs = new Map<number, Vector3>();
        let previous = at(0).heading;
        let frames = 0;
        for (let tick = 1; tick <= 180; tick++) {
          const pose = at((tick * 1000) / 120);
          const turn = Math.acos(Math.cos(pose.heading - previous));
          expect(turn).toBeLessThan(0.05);
          previous = pose.heading;
          const drive = pose.hands?.leadStep?.drive ?? 0;
          if (drive > 1.24) break;
          if (drive < 0.82) continue;
          group.position.fromArray(pose.position);
          group.rotation.y = pose.heading;
          actor.setAnimation(pose.motion, pose.motionProgress, pose.hands, pose.strideWeight);
          group.updateMatrixWorld(true);
          // Follow identical studs for the entire loaded interval. The
          // original rotating run dragged this patch over 40 cm sideways.
          for (let i = 0; i < shoe.geometry.attributes.position.count; i++) {
            shoe.getVertexPosition(i, point).applyMatrix4(shoe.matrixWorld);
            if (point.y > INFIELD_HEIGHT + 0.002) studs.delete(i);
            else if (!frames) studs.set(i, point.clone());
            else if (studs.has(i)) expect(studs.get(i)!.distanceTo(point)).toBeLessThan(0.01);
          }
          frames++;
        }
        expect(frames).toBeGreaterThan(8);
        expect(studs.size).toBeGreaterThanOrEqual(10);
        actor.dispose();
      }
    } finally {
      factory.dispose();
    }
  },
);
