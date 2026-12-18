import { Scene, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { sampleFieldTransition } from "../../model";
import { sampleRoutines } from "../../model/routines";
import { game, sequence } from "../../model/transitionFixtures.testHelpers";
import { ActorPool } from "../../renderer/actorPool";
import { loadCharacterFactory } from "../index";
import { loadExport, mockPlayerTextures } from "../rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each([0, 1] as const)(
  "passes one bat and removes the weight before team %i enters the box",
  async (atBat) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const scene = new Scene();
    const pool = new ActorPool(scene, factory);
    const change = sequence(
      { ...game, atBat },
      { ...game, atBat, pitchKey: 3, batterIndex: [1, 1] },
    );
    try {
      let previous: Vector3 | undefined;
      for (let i = 0; i <= 172; i++) {
        const p = 0.57 + i / 400;
        const frame = sampleRoutines(sampleFieldTransition(change, p), {
          snapshot: change.snapshot,
          play: change.play!,
          progress: 1,
          speed: 6500,
          restMs: 0,
          transitionProgress: p,
        });
        const actor = (slot: string) => frame.players.find((a) => a.slot === slot)!;
        const players = [
          actor("dugout"),
          actor("in-hole"),
          actor("on-deck"),
          frame.players.find((a) => a.role === "batter")!,
        ];
        pool.update({ ...frame, players }, 0);
        const [coach, reserve, deck, hitter] = scene.children;
        const bat = reserve.getObjectByName("baseballBat")!;
        if (p > 0.58) {
          expect(bat.visible).toBe(true);
          const knob = bat.getWorldPosition(new Vector3());
          if (previous) expect(knob.distanceTo(previous), String(p)).toBeLessThan(0.081);
          previous = knob;
        }
        if (p > 0.83 && p < 0.85) {
          for (const [actor, side, y] of [
            [coach, atBat === 0 ? "left" : "right", 0.18],
            [reserve, players[1].handedness === "R" ? "right" : "left", 0.08],
          ] as const) {
            const palm = actor.getObjectByName(side + "Finger3_1")!.getWorldPosition(new Vector3());
            expect(bat.localToWorld(new Vector3(0, y, 0)).distanceTo(palm)).toBeLessThan(0.095);
          }
        }
        const sleeve = deck.getObjectByName("trainingSleeve")!;
        expect(sleeve.visible).toBe(true);
        expect(hitter.getObjectByName("trainingSleeve")!.visible).toBe(false);
        expect(reserve.getObjectByName("trainingSleeve")!.visible).toBe(false);
        if (p < 0.61 || p > 0.96)
          expect(sleeve.getWorldPosition(new Vector3()).y).toBeCloseTo(0.05, 3);
        if (p > 0.71 && p < 0.86) {
          expect(Math.hypot(sleeve.position.x, sleeve.position.z)).toBeLessThan(0.001);
          expect(sleeve.position.y).toBeCloseTo(0.672, 3);
        }
      }
    } finally {
      pool.dispose();
      factory.dispose();
    }
  },
);
