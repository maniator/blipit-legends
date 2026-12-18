import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ATTEMPT } from "../model/actionClock";
import { BASES } from "../model/field";
import { sampleBroadcastPlay } from "../model/movement";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["R", "L"] as const)(
  "steps to the bag and keeps the throw in the %s catcher's hand through release",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    for (const id of ["backstop", "a2", "actor-126", "short"]) {
      const actor = factory.createCharacter({
        id,
        name: "Catcher",
        number: 8,
        handedness,
        role: "catcher",
        color: "#742254",
      });
      const lead = handedness === "R" ? "left" : "right";
      const joint = (name: string) =>
        actor.group.getObjectByName(name)!.getWorldPosition(new Vector3());
      try {
        for (const targetBase of [2, 3] as const) {
          const before: typeof game = {
            ...game,
            baseLayout: targetBase === 2 ? [1, 0, 0] : [0, 1, 0],
            baseRunnerIds: targetBase === 2 ? ["test", null, null] : [null, "test", null],
          };
          const play = event(before, before, { kind: "steal", targetBase });
          play.before.players.find((p) => p.role === "catcher")!.handedness = handedness;
          const sample = (p: number) => {
            const frame = sampleBroadcastPlay(play, p);
            const pose = frame.players.find((p) => p.role === "catcher")!;
            actor.group.position.fromArray(pose.position);
            actor.group.rotation.y = pose.heading;
            actor.setAnimation(pose.motion, pose.motionProgress, pose.hands);
            actor.group.updateMatrixWorld(true);
            return {
              pose,
              foot: joint(lead + "Foot"),
              head: joint("head"),
              hip: joint("hips"),
              ball: new Vector3(...frame.ball),
            };
          };
          const start = sample(ATTEMPT.receive);
          const release = sample(ATTEMPT.throw);
          expect(release.head.y - start.head.y).toBeGreaterThan(0.25);
          const stride = release.foot.clone().sub(start.hip).setY(0);
          const lane = new Vector3(...BASES[targetBase]).sub(start.hip).setY(0);
          expect(stride.angleTo(lane)).toBeLessThan(0.27);
          expect(stride.length()).toBeGreaterThan(0.65);
          let error = 0,
            when = 0;
          for (let n = 420; n <= 700; n += 2) {
            const p = n / 1000;
            const { pose, foot, ball } = sample(p);
            if (p <= ATTEMPT.throw) {
              expect(pose.hands?.holding).toBe(p <= ATTEMPT.transfer ? "glove" : "throwing");
              const miss = new Vector3(...actor.ballPosition!()!).distanceTo(ball);
              if (miss > error) {
                when = p;
                error = miss;
              }
            } else expect(pose.hands?.holding).toBeUndefined();
            if (p >= 0.584) expect(foot.distanceTo(release.foot), p + " foot").toBeLessThan(0.016);
          }
          expect(error, "base " + targetBase + " at " + when).toBeLessThan(0.008);
          expect(sample(ATTEMPT.throw).ball).toEqual(release.ball);
        }
      } finally {
        actor.dispose();
      }
    }
    factory.dispose();
  },
);
