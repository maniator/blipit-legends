import { type SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { assignments } from "../model/coverage";
import { sampleBroadcastPlay } from "../model/movement";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "../model/play";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { BROADCAST_REALISTIC_PACE_MS } from "../pacingConstants";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

// Track the same studs for the entire time they share a contact patch.
// The heel can move freely as the foot pivots over the toes.
function cleat(mesh: SkinnedMesh, side: string) {
  const indices = mesh.geometry.attributes.skinIndex;
  const shoe = Array.from({ length: indices.count }, (_, i) => i).filter((i) => {
    const name = mesh.skeleton.bones[indices.getX(i)].name;
    return name === side + "Foot" || name === side + "Toe";
  });
  const planted = new Map<number, Vector3>();
  const vertex = new Vector3();
  return () => {
    let low = Infinity;
    let slip = 0;
    for (const i of shoe) {
      mesh.getVertexPosition(i, vertex).applyMatrix4(mesh.matrixWorld);
      low = Math.min(low, vertex.y);
      if (vertex.y > 0.003) {
        planted.delete(i);
        continue;
      }
      const start = planted.get(i);
      if (start) slip = Math.max(slip, Math.hypot(vertex.x - start.x, vertex.z - start.z));
      else planted.set(i, vertex.clone());
    }
    if (planted.size < 8) planted.clear();
    return { low, slip: planted.size ? slip : 0 };
  };
}

it.each([
  [16, "p_fix_home_6"],
  [43, "p_fix_home_8"],
  [125, "p_fix_away_8"],
  // Short, broad and tall, narrow builds stress the same recovery.
  [16, "fielder-2361"],
  [16, "fielder-9571"],
] as const)("plants the cleats in sequence after dive #%i (%s)", async (pitchKey, id) => {
  const play = event(
    game,
    { ...game, pitchKey },
    {
      kind: "flyout",
      contact: "line",
      pitchType: pitchKey === 16 ? "curveball" : "fastball",
    },
  );
  play.before.teams =
    pitchKey === 16 ? ["ct_fixture_away_00", "ct_fixture_home_00"] : ["LAK", "RIV"];
  const [{ player, motion, catchAt }] = assignments(play);
  expect(motion).toBe("dive");
  const pace = BROADCAST_REALISTIC_PACE_MS;
  const take = broadcastElapsedAtProgress(pace, play, catchAt);
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  try {
    for (const handedness of ["L", "R"] as const) {
      Object.assign(player, { id, handedness });
      const actor = factory.createCharacter(player);
      const group = actor.group;
      const lead = handedness === "R" ? "left" : "right";
      const trail = handedness === "R" ? "right" : "left";
      const mesh = group.getObjectByName("Footwear") as SkinnedMesh;
      const front = cleat(mesh, lead);
      const back = cleat(mesh, trail);
      const pants = group.getObjectByName("Uniform") as SkinnedMesh;
      const skin = pants.geometry.attributes.skinIndex;
      const leg = Array.from({ length: skin.count }, (_, i) => i).filter((i) => {
        const bone = pants.skeleton.bones[skin.getX(i)].name;
        return bone === trail + "Shin" || bone === trail + "Thigh";
      });
      expect(leg.length).toBeGreaterThan(0);
      const limbs = [lead, trail].flatMap((side) =>
        ["Thigh", "Shin", "Foot"].map((name) => group.getObjectByName(side + name)!),
      );
      const pose = (ms: number) => {
        const p = ms ? broadcastProgressAtElapsed(pace, play, take + ms) : catchAt;
        const frame = sampleBroadcastPlay(play, p);
        const f = frame.players.find((a) => a.id === id)!;
        group.position.fromArray(f.position);
        group.rotation.y = f.heading;
        actor.setAnimation(f.motion, f.motionProgress, f.hands, f.strideWeight, f.defense);
        group.updateMatrixWorld(true);
        expect(f.hands?.holding).toBe("glove");
        expect(
          new Vector3(...actor.ballPosition!()!).distanceTo(new Vector3(...frame.ball)),
        ).toBeLessThan(0.008);
        return limbs.map((joint) => joint.quaternion.clone());
      };
      try {
        const catchPose = pose(0);
        const rise = pose(1320);
        let previous = pose(680);
        for (let ms = 700; ms <= 3240; ms += 20) {
          const current = pose(ms);
          const turn = current.map((q, i) => q.angleTo(previous[i]));
          expect(Math.max(...turn), "joint angle at " + ms).toBeLessThan(0.3);
          previous = current;
          const a = front();
          const b = back();
          expect(Math.min(a.low, b.low)).toBeGreaterThan(-0.005);
          expect(Math.max(a.slip, b.slip), "loaded skid at " + ms).toBeLessThan(0.018);
          if (ms >= 930 && ms <= 1140) {
            const point = new Vector3();
            let floor = Infinity;
            for (const i of leg) {
              pants.getVertexPosition(i, point).applyMatrix4(pants.matrixWorld);
              floor = Math.min(floor, point.y);
            }
            expect(floor, "trailing knee at " + ms).toBeGreaterThan(-0.005);
          }
          if (ms >= 1100 && ms <= 1540) expect(b.low).toBeLessThan(0.004);
          if (ms >= 1520) expect(a.low).toBeLessThan(0.004);
          if (ms === 1200) expect(a.low).toBeGreaterThan(0.02);
          if (ms === 2120) expect(b.low).toBeGreaterThan(0.04);
          if (ms >= 2940) expect(b.low).toBeLessThan(0.004);
        }
        expect(pose(1320)).toEqual(rise);
        expect(pose(0)).toEqual(catchPose);
      } finally {
        actor.dispose();
      }
    }
  } finally {
    factory.dispose();
  }
});
