import { type SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { BAG_SIZE, BAG_TOP, BASES } from "../model/field";
import { batterPose, runnerDestinations, runnerPose } from "../model/running";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

function sole(shoe: SkinnedMesh, base: number) {
  const [x, , z] = BASES[base];
  const v = new Vector3();
  let low = Infinity;
  for (let i = 0; i < shoe.geometry.attributes.position.count; i++) {
    shoe.getVertexPosition(i, v).applyMatrix4(shoe.matrixWorld);
    const dx = v.x - x,
      dz = v.z - z;
    if (Math.abs(dx) + Math.abs(dz) < BAG_SIZE * Math.SQRT1_2) low = Math.min(low, v.y);
  }
  return low;
}

it.each(["L", "R"] as const)(
  "steps on the foul edge of first while running through it from the %s box",
  async (side) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      const before = {
        ...game,
        handednessByTeam: [{ a0: side }, {}] as typeof game.handednessByTeam,
      };
      const play = event(before, game, { kind: "groundout", contact: "ground", forceBase: 1 });
      const batter = play.before.players.find((p) => p.role === "batter")!;
      expect(batter.handedness).toBe(side);
      const actor = factory.createCharacter(batter);
      const ankle = actor.group.getObjectByName("leftFoot")!;
      const shoe = actor.group.getObjectByName("Footwear") as SkinnedMesh;
      const foot = (phase: number) => {
        const p = batterPose(play, batter, phase);
        expect(p.motion).toBe("run");
        actor.group.position.fromArray(p.position);
        actor.group.rotation.y = p.heading;
        actor.setAnimation(p.motion, p.motionProgress, p.hands, p.strideWeight);
        actor.group.updateMatrixWorld(true);
        return ankle.getWorldPosition(new Vector3());
      };
      const at = foot(0.98);
      expect(Math.abs(sole(shoe, 1) - BAG_TOP)).toBeLessThan(0.008);
      for (const phase of [0.977, 0.979, 0.982, 0.985, 0.98]) {
        expect(foot(phase).distanceTo(at)).toBeLessThan(0.008);
      }
      expect(foot(0.999).distanceTo(at)).toBeGreaterThan(0.52);
    } finally {
      factory.dispose();
    }
  },
);

it.each(["L", "R"] as const)(
  "plants the inside cleat on each turn for the %s hitter and the runner ahead",
  async (side) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      const before = {
        ...game,
        handednessByTeam: [{ a0: side, a1: side }, {}] as typeof game.handednessByTeam,
        baseLayout: [1, 0, 0] as typeof game.baseLayout,
        baseRunnerIds: ["a1", null, null] as typeof game.baseRunnerIds,
      };
      const play = event(before, { ...game, score: [2, 0] }, { kind: "home-run", contact: "deep" });
      const destinations = runnerDestinations(play);
      for (const role of ["batter", "runner"] as const) {
        const player = play.before.players.find((p) => p.role === role)!;
        const actor = factory.createCharacter(player);
        const ankle = actor.group.getObjectByName("leftFoot")!;
        const shoe = actor.group.getObjectByName("Footwear") as SkinnedMesh;
        const marks = new Map<number, Vector3>();
        const samples = [0, 0, 0, 0];
        for (let i = 0; i < 2000; i++) {
          const p = i / 2000;
          const f =
            role === "batter"
              ? batterPose(play, player, p)
              : runnerPose(play, player, p, destinations);
          const c = f.hands?.corner;
          if (!c || Math.abs(c.metres) > 0.24) continue;
          actor.group.position.fromArray(f.position);
          actor.group.rotation.y = f.heading;
          actor.setAnimation(f.motion, f.motionProgress, f.hands, f.strideWeight);
          actor.group.updateMatrixWorld(true);
          const pos = ankle.getWorldPosition(new Vector3());
          const mark = marks.get(c.base);
          if (mark) expect(pos.distanceTo(mark), role + " ankle at " + c.base).toBeLessThan(0.008);
          else marks.set(c.base, pos);
          expect(
            Math.abs(sole(shoe, c.base) - BAG_TOP),
            role + " shoe at " + c.base + " delta " + c.metres,
          ).toBeLessThan(0.008);
          samples[c.base]++;
        }
        expect([...marks.keys()]).toEqual(role === "batter" ? [1, 2, 3] : [2, 3]);
        for (const base of marks.keys()) expect(samples[base]).toBeGreaterThan(2);
      }
    } finally {
      factory.dispose();
    }
  },
);
