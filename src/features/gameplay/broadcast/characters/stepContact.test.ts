import { Scene, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { type BroadcastFrame, sampleBroadcastPlay, sampleFieldTransition } from "../model";
import { BAG_TOP, INFIELD_HEIGHT } from "../model/field";
import { game, sequence } from "../model/transitionFixtures.testHelpers";
import { ActorPool } from "../renderer/actorPool";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["L", "R"] as const)(
  "plants both %s hitter's cleats on the last step and blends the turn into a lead",
  async (side) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const scene = new Scene();
    const pool = new ActorPool(scene, factory);
    try {
      const before = { ...game, handednessByTeam: [{ a0: side }, {}] } as typeof game;
      const exchange = sequence(
        before,
        {
          ...before,
          batterIndex: [1, 0],
          baseLayout: [1, 0, 0],
          baseRunnerIds: ["a0", null, null],
        },
        { kind: "single", contact: "line" },
      );
      const pose = (frame: BroadcastFrame) => {
        const player = frame.players.find((p) => p.id === "a0")!;
        pool.update({ ...frame, players: [player] }, 0);
        const root = scene.children[0];
        // The bat used in this play may still be lying in the box.
        // It must never travel with the new runner or appear on a base.
        const bat = root.getObjectByName("baseballBat");
        if (player.hands?.boxExit) {
          expect(bat?.visible).toBe(true);
          const knob = bat!.getWorldPosition(new Vector3());
          expect(knob.distanceTo(root.position)).toBeGreaterThan(24);
          expect(Math.hypot(knob.x, knob.z)).toBeLessThan(2.5);
          expect(knob.y).toBeLessThan(0.08);
        } else expect(bat?.visible).not.toBe(true);
        return ["leftFoot", "rightFoot", "hips", "head"].map((name) =>
          root.getObjectByName(name)!.getWorldPosition(new Vector3()),
        );
      };
      const onBase = pose(sampleBroadcastPlay(exchange.play!, 0.98));
      // One support on the raised pad, the other on the clay. Compare
      // ankle heights from their actual surfaces, including actor scale.
      for (const [i, ground] of [BAG_TOP, INFIELD_HEIGHT].entries()) {
        const height = onBase[i].y - ground;
        expect(height).toBeGreaterThan(0.081);
        expect(height).toBeLessThan(0.1);
      }
      let prior = onBase;
      for (let i = 0; i <= 30; i++) {
        const next = pose(sampleFieldTransition(exchange, 0.000001 + i / 250));
        const distance = Math.max(...next.map((v, j) => v.distanceTo(prior[j])));
        expect(distance, "step " + i).toBeLessThan(i === 0 ? 0.009 : 0.07);
        prior = next;
      }
    } finally {
      pool.dispose();
      factory.dispose();
    }
  },
);
