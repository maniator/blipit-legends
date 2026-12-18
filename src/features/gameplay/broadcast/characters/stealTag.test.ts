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
  "clears the sliding lane and sweeps the %s thrower's mitt to the reaching hand",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const fielder = factory.createCharacter({
      role: "fielder",
      id: "fielder",
      name: "Fielder",
      handedness,
      color: "#224477",
      number: 14,
    });
    const joint = (person: typeof fielder, name: string) =>
      person.group.getObjectByName(name)!.getWorldPosition(new Vector3());
    try {
      for (const side of ["R", "L"] as const) {
        const runner = factory.createCharacter({
          role: "runner",
          id: "Hunt",
          name: "Hunt",
          handedness: side,
          color: "#335544",
          number: 19,
        });
        for (const stealBase of [2, 3] as const) {
          const second = stealBase === 2;
          const match: typeof game = {
            ...game,
            baseLayout: second ? [1, 0, 0] : [0, 1, 0],
            baseRunnerIds: second ? ["Hunt", null, null] : [null, "Hunt", null],
          };
          for (const kind of ["steal", "caught-stealing"] as const) {
            const play = event(match, match, { kind, targetBase: stealBase });
            for (const player of play.before.players)
              player.handedness = player.role === "runner" ? side : handedness;
            const label = [side, kind, stealBase].join(" ");
            for (let i = 1000 * ATTEMPT.catch; i < 1000; i += 5) {
              const p = i / 1000;
              const frame = sampleBroadcastPlay(play, p);
              const cover = frame.players.find((a) => a.defense?.role === "cover")!;
              const reacher = frame.players.find((a) => a.attempt)!;
              for (const [actor, pose] of [
                [runner, reacher],
                [fielder, cover],
              ] as const) {
                actor.group.position.fromArray(pose.position);
                actor.group.rotation.y = pose.heading;
                actor.setAnimation(
                  pose.motion,
                  pose.motionProgress,
                  pose.hands,
                  pose.strideWeight,
                  pose.defense,
                );
              }
              const ball = new Vector3(...fielder.ballPosition!()!);
              expect(ball.distanceTo(new Vector3(...frame.ball)), label).toBeLessThan(0.008);
              const helmet = joint(runner, "head");
              for (const knee of ["leftShin", "rightShin"])
                expect(joint(fielder, knee).distanceTo(helmet), label).toBeGreaterThan(0.28);
              if (p === ATTEMPT.tag) {
                const wrist = joint(runner, (side === "L" ? "right" : "left") + "Hand");
                expect(wrist.distanceTo(ball), label).toBeLessThan(0.185);
                const gap = wrist.distanceTo(new Vector3(...BASES[stealBase]));
                if (kind === "steal") expect(gap).toBeLessThan(0.21);
                else expect(gap).toBeGreaterThan(0.32);
              }
            }
          }
        }
        runner.dispose();
      }
    } finally {
      fielder.dispose();
      factory.dispose();
    }
  },
);
