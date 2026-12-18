import { Scene, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { sampleFieldTransition } from "../../model";
import { distanceXZ, PLATE_HEIGHT } from "../../model/field";
import { sampleRoutines } from "../../model/routines";
import { game, sequence } from "../../model/transitionFixtures.testHelpers";
import { ActorPool } from "../../renderer/actorPool";
import { loadCharacterFactory } from "../index";
import { loadExport, mockPlayerTextures } from "../rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each([0, 1] as const)(
  "walks around team %s's catcher and brushes only an empty plate",
  async (atBat) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const scene = new Scene();
    const pool = new ActorPool(scene, factory);
    const change = sequence(
      { ...game, atBat },
      {
        ...game,
        atBat,
        batterIndex: [1, 1],
        pitchKey: 8,
        baseLayout: [1, 0, 0],
        baseRunnerIds: [atBat === 0 ? "a0" : "h0", null, null],
      },
      { kind: "single", contact: "line" },
    );
    const xs: number[] = [];
    let lowest = Infinity;
    try {
      let last = change.source!.players.find((a) => a.role === "umpire")!;
      for (let i = 0; i <= 200; i++) {
        const p = i / 200;
        const frame = sampleRoutines(sampleFieldTransition(change, p), {
          snapshot: change.snapshot,
          play: change.play!,
          progress: 1,
          speed: 6500,
          restMs: 0,
          transitionProgress: p,
        });
        const ump = frame.players.find((a) => a.role === "umpire")!;
        for (const other of frame.players)
          if (other !== ump)
            expect(
              distanceXZ(ump.position, other.position),
              other.role + " at " + p,
            ).toBeGreaterThan(0.67);
        expect(distanceXZ(ump.position, last.position)).toBeLessThan(0.135);
        last = ump;
        pool.update({ ...frame, players: [ump] }, 0);
        if (ump.routine?.kind === "brush") {
          const actor = scene.children[0];
          const brush = actor.getObjectByName("plateBrush")!;
          const bottom = brush.localToWorld(new Vector3(0, -0.086, 0));
          lowest = Math.min(lowest, bottom.y);
          if (bottom.y < PLATE_HEIGHT + 0.02) {
            const finger = actor.getObjectByName("rightFinger3_1")!.getWorldPosition(new Vector3());
            expect(brush.getWorldPosition(new Vector3()).distanceTo(finger)).toBeLessThan(0.09);
            expect(Math.abs(bottom.z)).toBeLessThan(0.205);
            xs.push(bottom.x);
          }
        }
      }
      expect(lowest).toBeGreaterThan(PLATE_HEIGHT - 0.016);
      expect(xs.length).toBeGreaterThan(10);
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(0.215);
      expect(last.position).toEqual(
        change.snapshot.players.find((a) => a.role === "umpire")!.position,
      );
    } finally {
      pool.dispose();
      factory.dispose();
    }
  },
);
