import { Quaternion, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { PITCH_CONTACT, sampleBroadcastPlay, sampleFieldTransition } from "../model";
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

it.each([
  [
    "R",
    "game_2w1sWOvvXKKT",
    209,
    { kind: "groundout", pitchType: "fastball", contact: "ground", forceBase: 1 },
  ],
  ["L", "athlete-reach-272", 51, { kind: "flyout", pitchType: "slider", contact: "deep" }],
] as const)(
  "opens the %s hitter's trailing hand without flipping the wrist into the knob",
  async (side, gameId, key, result) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const before = {
      ...game,
      gameInstanceId: gameId,
      pitchKey: key - 1,
      atBat: 1 as const,
      handednessByTeam: [{}, { h0: side }] as typeof game.handednessByTeam,
    };
    const play = event(before, { ...before, pitchKey: key }, result);
    play.before.strikes = 2;
    const hitter = play.before.players.find((p) => p.role === "batter")!;
    hitter.id = "p_fix_home_4";
    expect(hitter.handedness).toBe(side);
    const actor = factory.createCharacter(hitter);
    const { group } = actor;
    const name = side === "R" ? "right" : "left";
    const finger = group.getObjectByName(name + "Finger2_1")!;
    const hand = group.getObjectByName(name + "Hand")!;
    const knuckles = (prefix: string) =>
      Array.from(
        { length: 5 },
        (_, i) => group.getObjectByName(prefix + "Finger" + (i + 1) + "_1")!,
      );
    const upper = knuckles(name);
    const lower = knuckles(side === "R" ? "left" : "right");
    const bat = group.getObjectByName("baseballBat")!;
    const impact = broadcastElapsedAtProgress(speed, play, PITCH_CONTACT);
    const sample = (ms: number) => {
      const phase = broadcastProgressAtElapsed(speed, play, impact + ms);
      const frame = sampleBroadcastPlay(play, phase).players.find((p) => p.role === "batter")!;
      group.position.fromArray(frame.position);
      group.rotation.y = frame.heading;
      actor.setAnimation(frame.motion, frame.motionProgress, frame.hands, frame.strideWeight);
      return {
        wrist: hand.getWorldPosition(new Vector3()),
        angle: hand.getWorldQuaternion(new Quaternion()).normalize(),
        curl: finger.quaternion.angleTo(new Quaternion()),
        air: frame.hands!.boxExit!.airborne,
      };
    };
    try {
      // The tall right-handed hitter flipped his palm 29 ms after
      // releasing the bat and crossed the knob another 34 ms later.
      const release = sample(390);
      expect(release.air).toBeCloseTo(0, 5);
      let previous = release;
      for (let ms = 391; ms <= 508; ms++) {
        const next = sample(ms);
        const local = bat.worldToLocal(next.wrist.clone());
        local.y -= Math.min(0.19, Math.max(0, local.y));
        expect(local.length(), String(ms)).toBeGreaterThan(0.055);
        expect(next.wrist.distanceTo(previous.wrist), String(ms)).toBeLessThan(0.008);
        expect(next.angle.angleTo(previous.angle), String(ms)).toBeLessThan(0.06);
        // Neither glove should close back over the other when the
        // upper hand returns across the body after the release.
        const points = lower.map((bone) => bone.getWorldPosition(new Vector3()));
        for (const bone of upper) {
          const joint = bone.getWorldPosition(new Vector3());
          const gap = Math.min(...points.map((point) => point.distanceTo(joint)));
          expect(gap, String(ms)).toBeGreaterThan(0.025);
        }
        previous = next;
      }
      expect(previous.curl).toBeLessThan(release.curl * 0.3);
      expect(sample(390)).toEqual(release);
    } finally {
      actor.dispose();
      factory.dispose();
    }
  },
);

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
