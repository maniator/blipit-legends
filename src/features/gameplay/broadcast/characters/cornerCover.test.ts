import { Mesh, type Object3D, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { BASES, distanceXZ } from "../model/field";
import { sampleBroadcastPlay } from "../model/movement";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "../model/play";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { BROADCAST_REALISTIC_PACE_MS as pace } from "../pacingConstants";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

// Project the actual posed surfaces onto the line between the players.
// A gap between the projections guarantees that even the mitt, spikes
// and swinging arms cannot touch. The loose bat stays near the plate.
function extent(group: Object3D, axis: Vector3) {
  const point = new Vector3();
  let far = -Infinity;
  group.traverseVisible((mesh) => {
    if (!(mesh instanceof Mesh)) return;
    if (mesh.name === "baseballBat") {
      expect(mesh.getWorldPosition(point).distanceTo(group.position)).toBeGreaterThan(12);
      return;
    }
    for (let i = 0; i < mesh.geometry.attributes.position.count; i++) {
      mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
      far = Math.max(far, point.sub(group.position).dot(axis));
    }
  });
  expect(far).toBeGreaterThan(0);
  return far;
}

const cases = [
  // Lakewood at Riverside, seeds 30nl0i (walk-off) and ku6bz (tie).
  [351, 1, "deep", "slider", "p_fix_home_7", 38, "p_fix_away_2", 3],
  [230, 0, "line", "curveball", "p_fix_away_8", 19, "p_fix_home_2", 13],
] as const;

// Skinning both players at 30 fps can exceed a single worker's time
// budget. Check both sides of the plant, including the touch in each.
it.each(
  cases.flatMap((row) =>
    (["approach", "exit"] as const).map((leg) => ({ row, leg, pitchKey: row[0] })),
  ),
)(
  "clears the first baseman on the home-run $leg on pitch $pitchKey",
  async ({ row: [pitchKey, atBat, contact, pitchType, hitter, shirt, first, number], leg }) => {
    const before = { ...game, atBat };
    const play = event(before, { ...before, pitchKey }, { kind: "home-run", contact, pitchType });
    play.before.teams = ["ct_fixture_away_00", "ct_fixture_home_00"];
    const batter = play.before.players.find((p) => p.role === "batter")!;
    const guard = play.before.players.find((p) => p.slot === "1B")!;
    Object.assign(batter, { id: hitter, number: shirt, handedness: "R" });
    Object.assign(guard, { id: first, number, handedness: "R" });
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      const actors = [batter, guard].map((p) => factory.createCharacter(p));
      const start = broadcastElapsedAtProgress(pace, play, 0.66);
      const end = broadcastElapsedAtProgress(pace, play, 0.69);
      let touched = false;
      for (let ms = start; ms <= end; ms += 1000 / 30) {
        const phase = broadcastProgressAtElapsed(pace, play, ms);
        const frame = sampleBroadcastPlay(play, phase);
        const foot = frame.players.find((p) => p.id === hitter)!.position;
        if (distanceXZ(foot, BASES[1]) < 0.15) touched = true;
        if (leg === "exit" && !touched) continue;
        const [h, g] = [hitter, first].map((id, i) => {
          const row = frame.players.find((p) => p.id === id)!;
          const actor = actors[i];
          actor.group.position.fromArray(row.position);
          actor.group.rotation.y = row.heading;
          actor.setAnimation(
            row.motion,
            row.motionProgress,
            row.hands,
            row.strideWeight,
            row.defense,
          );
          actor.group.updateMatrixWorld(true);
          return actor.group;
        });
        const axis = g.position.clone().sub(h.position);
        const gap = axis.length();
        axis.normalize();
        expect(
          gap - extent(h, axis) - extent(g, axis.negate()),
          "clearance at " + ms,
        ).toBeGreaterThan(0.35);
        if (leg === "approach" && touched) break;
      }
      expect(touched).toBe(true);
    } finally {
      factory.dispose();
    }
  },
);
