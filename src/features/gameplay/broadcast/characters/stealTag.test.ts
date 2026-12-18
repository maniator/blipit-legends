import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ATTEMPT, attemptCatch } from "../model/actionClock";
import { BASES } from "../model/field";
import { sampleBroadcastPlay } from "../model/movement";
import { stealContact } from "../model/stealContact";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

// F230 produces a tall, broad torso that needs space as the runner sits up.
it.each([
  ["R", "fielder"],
  ["L", "fielder"],
  ["L", "F230"],
] as const)(
  "clears the lane and sweeps the mitt to the wrist or ankle with a %s thrower (%s)",
  async (handedness, fielderId) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const fielder = factory.createCharacter({
      role: "fielder",
      id: fielderId,
      name: "Fielder",
      handedness,
      color: "#224477",
      number: 14,
    });
    const joint = (person: typeof fielder, name: string) =>
      person.group.getObjectByName(name)!.getWorldPosition(new Vector3());
    const free = handedness === "L" ? "left" : "right";
    try {
      for (const [id, style] of [
        ["test", "headfirst"],
        ["Hunt", "feet-first"],
        ["Vega", "feet-first"],
      ] as const)
        for (const side of ["R", "L"] as const) {
          const runner = factory.createCharacter({
            role: "runner",
            id,
            name: id,
            handedness: side,
            color: "#335544",
            number: 19,
          });
          for (const stealBase of [2, 3] as const) {
            const second = stealBase === 2;
            const match: typeof game = {
              ...game,
              baseLayout: second ? [1, 0, 0] : [0, 1, 0],
              baseRunnerIds: second ? [id, null, null] : [null, id, null],
            };
            for (const kind of ["steal", "caught-stealing"] as const) {
              const play = event(match, match, { kind, targetBase: stealBase });
              expect(stealContact(play).style).toBe(style);
              expect(stealContact(play).hook).toBe(id === "Vega");
              for (const player of play.before.players)
                player.handedness = player.role === "runner" ? side : handedness;
              const label = [id, style, side, kind, stealBase].join(" ");
              const receipt = attemptCatch(stealBase);
              let tall = 0;
              let cleats: Vector3[] = [];
              let lastHeight = 0;
              for (let i = 1000 * receipt - 115; i < 1000; i += 5) {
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
                const hip = joint(fielder, "hips");
                if (i === 1000 * receipt - 115) tall = hip.y;
                if (p >= receipt - 0.025 && p <= receipt) {
                  expect(tall - hip.y, label + " sinks before the catch").toBeGreaterThan(0.11);
                }
                if (p < receipt) continue;
                if (p <= 0.965) {
                  // Open the bare hand for balance through the first step off the bag.
                  const elbow = joint(fielder, free + "Forearm");
                  const wrist = joint(fielder, free + "Hand");
                  const knuckle = joint(fielder, free + "Finger3_1");
                  const finger = joint(fielder, free + "Finger3_2");
                  const palm = knuckle.clone().sub(wrist);
                  expect(palm.angleTo(wrist.sub(elbow)), label + " wrist " + p).toBeLessThan(0.5);
                  expect(palm.angleTo(finger.sub(knuckle)), label + " curl " + p).toBeLessThan(
                    0.85,
                  );
                  for (const arm of ["left", "right"])
                    expect(
                      knuckle.distanceTo(joint(runner, arm + "Finger3_2")),
                      label + " free hand clears " + arm + " fingers at " + p,
                    ).toBeGreaterThan(0.1);
                }
                const feet = ["leftFoot", "rightFoot"].map((bone) => joint(fielder, bone));
                if (p === receipt) cleats = feet;
                if (p <= ATTEMPT.tag) {
                  for (const [k, foot] of feet.entries())
                    expect(foot.distanceTo(cleats[k]), label + " planted at " + p).toBeLessThan(
                      0.022,
                    );
                  if (lastHeight)
                    expect(hip.y - lastHeight, label + " continuous load at " + p).toBeLessThan(
                      0.003,
                    );
                  lastHeight = hip.y;
                }
                if (p === 0.955) {
                  const lead = handedness === "R" ? 1 : 0;
                  expect(feet[lead].y - cleats[lead].y, label + " clears the dirt").toBeGreaterThan(
                    0.028,
                  );
                  expect(
                    feet[1 - lead].distanceTo(cleats[1 - lead]),
                    label + " holds weight",
                  ).toBeLessThan(0.022);
                }
                const ball = new Vector3(...fielder.ballPosition!()!);
                expect(ball.distanceTo(new Vector3(...frame.ball)), label + " " + p).toBeLessThan(
                  0.008,
                );
                const helmet = joint(runner, "head");
                if (style === "feet-first" && p >= ATTEMPT.tag) {
                  for (const side of ["left", "right"]) {
                    const finger = joint(runner, side + "Finger3_2");
                    for (const bone of ["chest", "upperChest", "spine", "hips"]) {
                      expect(
                        finger.distanceTo(joint(fielder, bone)),
                        label + " " + p + " " + side + " " + bone,
                      ).toBeGreaterThan(0.21);
                    }
                  }
                  if (p >= 0.96) expect(ball.y, label + " release").toBeGreaterThan(0.52);
                }
                for (const knee of ["leftShin", "rightShin"])
                  expect(
                    joint(fielder, knee).distanceTo(helmet),
                    label + " " + knee + " " + p,
                  ).toBeGreaterThan(0.28);
                if (p === ATTEMPT.tag) {
                  const limb = style === "headfirst" ? "Hand" : "Foot";
                  const leading = joint(runner, (side === "L" ? "right" : "left") + limb);
                  expect(leading.distanceTo(ball), label).toBeLessThan(0.185);
                  const bag = new Vector3(...BASES[stealBase]);
                  if (kind === "steal") {
                    // The shoe and the wrist rest on top of the bag.
                    bag.y = 0.1125;
                    expect(leading.distanceTo(bag), label).toBeLessThan(0.15);
                  } else expect(leading.distanceTo(bag), label).toBeGreaterThan(0.32);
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
