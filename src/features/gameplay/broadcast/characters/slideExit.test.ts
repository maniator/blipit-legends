import { Quaternion, type SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ATTEMPT, attemptPhase, attemptTime } from "../model/actionClock";
import { BAG_SIZE, BAG_TOP, BASES, INFIELD_HEIGHT } from "../model/field";
import { sampleBroadcastPlay } from "../model/movement";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["R", "L"] as const)(
  "keeps the %s runner on the pad through the turn into the next lead",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      for (const base of [2, 3] as const)
        for (const [id, style] of [
          ["p_fix_home_9", base === 2 ? "headfirst" : "feet-first"],
          ["Vega", "hook"],
        ] as const) {
          const before: typeof game = {
            ...game,
            baseLayout: base === 2 ? [1, 0, 0] : [0, 1, 0],
            baseRunnerIds: base === 2 ? [id, null, null] : [null, id, null],
          };
          const after: typeof game = {
            ...game,
            baseLayout: base === 2 ? [0, 1, 0] : [0, 0, 1],
            baseRunnerIds: base === 2 ? [null, id, null] : [null, null, id],
          };
          const play = event(before, after, { kind: "steal", targetBase: base });
          const sample = (p: number) =>
            sampleBroadcastPlay(play, p).players.find(
              (player) => player.id === id && player.role === "runner",
            )!;
          const runner = sample(ATTEMPT.tag);
          expect(runner.hands?.slide?.hook ? "hook" : runner.hands?.slide?.style).toBe(style);
          expect(runner.hands?.slide?.settle).toBeUndefined();
          const actor = factory.createCharacter({ ...runner, handedness });
          const shoes = actor.group.getObjectByName("Footwear") as SkinnedMesh;
          const bag = new Vector3(...BASES[base]),
            point = new Vector3();
          const joints = [
            "hips",
            "neck",
            "leftShin",
            "rightShin",
            "leftFoot",
            "rightFoot",
            "leftHand",
            "rightHand",
            "leftForearm",
            "rightForearm",
          ].map((name) => actor.group.getObjectByName(name)!);
          const inspect = (p: number) => {
            const player = sample(p);
            actor.group.position.fromArray(player.position);
            actor.group.rotation.y = player.heading;
            actor.setAnimation(player.motion, player.motionProgress, player.hands);
            actor.group.updateMatrixWorld(true);
            let contact = Infinity,
              floor = Infinity;
            for (let i = 0; i < shoes.geometry.attributes.position.count; i++) {
              shoes.getVertexPosition(i, point).applyMatrix4(shoes.matrixWorld).sub(bag);
              if ((Math.abs(point.x) + Math.abs(point.z)) * Math.SQRT1_2 < BAG_SIZE / 2)
                contact = Math.min(contact, point.y - BAG_TOP);
              floor = Math.min(floor, point.y - INFIELD_HEIGHT);
            }
            expect(Math.abs(contact), [id, base, p].join(" ")).toBeLessThan(0.002);
            expect(floor).toBeGreaterThan(-0.002);
            return joints.map((joint) => {
              const orientation = new Quaternion();
              for (let bone: typeof joint | null = joint; bone; bone = bone.parent)
                orientation.premultiply(bone.quaternion);
              return {
                orientation: orientation.normalize(),
                position: joint.getWorldPosition(new Vector3()),
              };
            });
          };
          const end = attemptTime(play.kind, 1);
          let previous = inspect(attemptPhase(play.kind, end - 520));
          for (let dt = 512; dt > 0; dt -= 8) {
            const next = inspect(attemptPhase(play.kind, end - dt));
            for (const [i, { position, orientation }] of next.entries()) {
              expect(position.distanceTo(previous[i].position), joints[i].name).toBeLessThan(0.08);
              expect(orientation.angleTo(previous[i].orientation), joints[i].name).toBeLessThan(
                0.18,
              );
            }
            previous = next;
          }
          // Simulate the last interpolated play frame followed by the idle snapshot.
          const last = inspect(0.999999),
            idle = inspect(1);
          for (const [i, { position, orientation }] of idle.entries()) {
            expect(position.distanceTo(last[i].position), joints[i].name).toBeLessThan(0.0001);
            expect(orientation.angleTo(last[i].orientation), joints[i].name).toBeLessThan(0.0001);
          }
          actor.dispose();
        }
    } finally {
      factory.dispose();
    }
  },
);
