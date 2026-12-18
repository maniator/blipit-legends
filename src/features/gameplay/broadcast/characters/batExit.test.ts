import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { sampleFieldTransition } from "../model";
import { BOX_CHALK } from "../model/field";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "../model/play";
import { leaveBox } from "../model/postContact";
import { batterPose } from "../model/running";
import { event, game, sequence } from "../model/transitionFixtures.testHelpers";
import { BROADCAST_REALISTIC_PACE_MS as speed } from "../pacingConstants";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it("keeps the discarded bat on the dirt until the next camera angle, including backward seeks", async () => {
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  try {
    const change = sequence(
      game,
      { ...game, score: [1, 0], batterIndex: [1, 0] },
      { kind: "home-run", contact: "deep" },
    );
    const scorer = (p: number) =>
      sampleFieldTransition(change, p).players.find((player) => player.id === "a0")!;
    const actor = factory.createCharacter(scorer(0));
    const bat = actor.group.getObjectByName("baseballBat")!;
    const sample = (p: number) => {
      const frame = scorer(p);
      actor.group.position.fromArray(frame.position);
      actor.group.rotation.y = frame.heading;
      actor.setAnimation(frame.motion, frame.motionProgress, frame.hands, frame.strideWeight);
      actor.group.updateMatrixWorld(true);
      expect(bat.visible, "transition " + p).toBe(p < 0.25);
      return [bat.getWorldPosition(new Vector3()), bat.localToWorld(new Vector3(0, 0.82, 0))];
    };
    const at = sample(0);
    expect(at[0].y - 0.023).toBeCloseTo(BOX_CHALK, 3);
    for (const p of [0.001, 0.02, 0.14, 0.2499, 0.25, 0.27, 0.23, 0.01]) {
      const ends = sample(p);
      if (p < 0.25)
        for (const [i, point] of ends.entries())
          expect(point.distanceTo(at[i])).toBeLessThan(0.001);
    }
  } finally {
    factory.dispose();
  }
});

it.each(["L", "R"] as const)(
  "keeps the %s hitter and dropped bat continuous across the first stride and replay seeks",
  async (side) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      const before = {
        ...game,
        handednessByTeam: [{ a0: side }, {}] as typeof game.handednessByTeam,
      };
      const initial = event(before, game, { kind: "groundout", contact: "ground", forceBase: 1 });
      const batter = initial.before.players.find((p) => p.role === "batter")!;
      const actor = factory.createCharacter(batter);
      const bat = actor.group.getObjectByName("baseballBat")!;
      const joints = ["head", "hips", "leftFoot", "rightFoot", "leftHand", "rightHand"].map(
        (name) => actor.group.getObjectByName(name)!,
      );
      for (const outcome of [
        { kind: "groundout", contact: "ground", forceBase: 1 },
        { kind: "single", contact: "ground", bunt: true },
        { kind: "flyout", contact: "line" },
        { kind: "home-run", contact: "deep" },
        { kind: "walk", intentional: false },
        { kind: "walk", intentional: true },
      ] as const) {
        const play = event(before, game, outcome);
        const departure = play.intentionalWalk ? 0.04 : leaveBox(play.kind);
        const first = broadcastElapsedAtProgress(speed, play, departure);
        const sample = (ms: number) => {
          const phase = broadcastProgressAtElapsed(speed, play, first + ms);
          const frame = batterPose(play, batter, phase);
          actor.group.position.fromArray(frame.position);
          actor.group.rotation.y = frame.heading;
          actor.setAnimation(frame.motion, frame.motionProgress, frame.hands, frame.strideWeight);
          actor.group.updateMatrixWorld(true);
          expect(bat.visible, outcome.kind + " " + ms).toBe(true);
          return {
            joints: joints.map((b) => b.getWorldPosition(new Vector3())),
            knob: bat.getWorldPosition(new Vector3()),
            barrel: bat.localToWorld(new Vector3(0, 0.82, 0)),
          };
        };
        const end = sample(-0.1);
        const step = sample(0.1);
        expect(step.barrel.distanceTo(end.barrel)).toBeLessThan(0.002);
        for (const [i, point] of step.joints.entries())
          expect(point.distanceTo(end.joints[i]), play.kind + " " + joints[i].name).toBeLessThan(
            0.008,
          );
        const pad = sample(980);
        const running = sample(1260);
        expect(pad.knob.y - 0.023).toBeCloseTo(BOX_CHALK, 3);
        expect(pad.barrel.y - 0.033).toBeCloseTo(BOX_CHALK, 2);
        expect(pad.joints[4].distanceTo(pad.joints[5])).toBeGreaterThan(0.24);
        expect(pad.barrel.distanceTo(running.barrel)).toBeLessThan(0.001);
        expect(pad.knob.distanceTo(running.knob)).toBeLessThan(0.001);
        expect(sample(-0.1)).toEqual(end);
      }
    } finally {
      factory.dispose();
    }
  },
);
