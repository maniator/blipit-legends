import { type SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { assignments } from "../model/coverage";
import { distanceXZ } from "../model/field";
import { sampleBroadcastPlay } from "../model/movement";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "../model/play";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { BROADCAST_REALISTIC_PACE_MS } from "../pacingConstants";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each([
  [784, "fastball", "R"],
  [947, "changeup", "L"],
] as const)(
  "blends a high running step into the slide on %i",
  async (pitchKey, pitchType, handedness) => {
    const play = event(game, { ...game, pitchKey }, { kind: "flyout", contact: "line", pitchType });
    play.before.teams = ["LAK", "RIV"];
    const [{ player, catchAt, motion }] = assignments(play);
    expect(motion).toBe("slide");
    Object.assign(player, { id: "p_fix_away_8", handedness });
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      const actor = factory.createCharacter({ ...player, color: "#114477" });
      const pace = BROADCAST_REALISTIC_PACE_MS;
      const at = broadcastElapsedAtProgress(pace, play, catchAt);
      let prior: Vector3[] = [];
      for (let ms = -600; ms <= -510; ms++) {
        const frame = sampleBroadcastPlay(play, broadcastProgressAtElapsed(pace, play, at + ms));
        const f = frame.players.find((x) => x.id === player.id)!;
        actor.group.position.fromArray(f.position);
        actor.group.rotation.y = f.heading;
        actor.setAnimation(f.motion, f.motionProgress, f.hands, f.strideWeight, f.defense);
        const joints = ["hips", "leftShin", "rightShin"].map((name) =>
          actor.group.getObjectByName(name)!.getWorldPosition(new Vector3()),
        );
        // No additional 2-4 cm drop when the height limit engages mid-stride.
        for (const [i, prev] of prior.entries())
          expect(Math.abs(joints[i].y - prev.y)).toBeLessThan(0.012);
        prior = joints;
      }
      actor.dispose();
    } finally {
      factory.dispose();
    }
  },
);

it.each(["L", "R"] as const)(
  "braces the %s throwing hand and plants one cleat at a time after the slide on #112",
  async (handedness) => {
    const play = event(game, { ...game, pitchKey: 112 }, { kind: "flyout", contact: "line" });
    play.before.teams = ["LAK", "RIV"];
    const [{ player, catchAt, motion }] = assignments(play);
    expect(motion).toBe("slide");
    Object.assign(player, { id: "p_fix_away_7", handedness });
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      const actor = factory.createCharacter({ ...player, color: "#114477" });
      const group = actor.group;
      const lead = handedness === "R" ? "left" : "right";
      const trail = handedness === "R" ? "right" : "left";
      const joint = (name: string) => group.getObjectByName(name)!.getWorldPosition(new Vector3());
      const skin = group.getObjectByName("Skin") as SkinnedMesh;
      const indices = skin.geometry.attributes.skinIndex;
      const fingers = Array.from({ length: indices.count }, (_, i) => i).filter((i) => {
        const name = skin.skeleton.bones[indices.getX(i)].name;
        return name === trail + "Hand" || name.startsWith(trail + "Finger");
      });
      const pose = (p: number) => {
        const frame = sampleBroadcastPlay(play, p);
        const f = frame.players.find((actor) => actor.id === player.id)!;
        group.position.fromArray(f.position);
        group.rotation.y = f.heading;
        actor.setAnimation(f.motion, f.motionProgress, f.hands, f.strideWeight, f.defense);
        group.updateMatrixWorld(true);
        return frame;
      };
      // The 112 replay used to drop upright into a seated pose in ~200 ms.
      // Check the last loaded step, heel skid and descent on the live clock.
      const pace = BROADCAST_REALISTIC_PACE_MS;
      const catchMs = broadcastElapsedAtProgress(pace, play, catchAt);
      const shoes = group.getObjectByName("Footwear") as SkinnedMesh;
      const shoeIndices = shoes.geometry.attributes.skinIndex;
      const sole = (side: string) => {
        const i = shoes.skeleton.bones.findIndex((b) => b.name === side + "Foot");
        const point = new Vector3();
        let floor = Infinity;
        for (let v = 0; v < shoeIndices.count; v++) {
          if (shoeIndices.getX(v) === i)
            floor = Math.min(
              floor,
              shoes.getVertexPosition(v, point).applyMatrix4(shoes.matrixWorld).y,
            );
        }
        return floor;
      };
      let previous = Infinity;
      for (let ms = -390; ms < 0; ms += 10) {
        pose(broadcastProgressAtElapsed(pace, play, catchMs + ms));
        const hip = joint("hips");
        if (ms === -380) {
          expect(hip.y).toBeLessThan(0.77);
          expect(
            group.worldToLocal(joint("upperChest")).z - group.worldToLocal(hip.clone()).z,
          ).toBeGreaterThan(0.12);
          expect(Math.abs(sole(trail))).toBeLessThan(0.005);
        }
        if (ms >= -240) expect(Math.abs(sole(lead))).toBeLessThan(0.005);
        if (Number.isFinite(previous)) {
          expect(previous - hip.y).toBeLessThan(0.03);
          expect(hip.y - previous).toBeLessThan(0.002);
        }
        previous = hip.y;
        const knee = joint(trail + "Shin"),
          ankle = joint(trail + "Foot");
        const toe = group.getObjectByName(trail + "Foot")!.getWorldDirection(new Vector3());
        expect(toe.angleTo(knee.clone().sub(ankle))).toBeGreaterThan(0.7);
        expect(ankle.sub(knee).angleTo(joint(trail + "Thigh").sub(knee))).toBeGreaterThan(0.75);
      }
      const sample = (phase: number) => {
        const frame = pose(catchAt + 0.5 * (phase - 0.5));
        expect(
          new Vector3(...actor.ballPosition!()!).distanceTo(new Vector3(...frame.ball)),
        ).toBeLessThan(0.008);
        const wrist = joint(trail + "Hand");
        const arm = wrist.clone().sub(joint(trail + "Forearm"));
        expect(arm.angleTo(joint(trail + "Finger3_1").sub(wrist))).toBeLessThan(1.5);
        expect(joint(lead + "Shin").distanceTo(joint(lead + "Hand"))).toBeGreaterThan(0.12);
        return { lead: joint(lead + "Foot"), trail: joint(trail + "Foot") };
      };
      for (const phase of [0.5, 0.55, 0.6]) {
        sample(phase);
        const vertex = new Vector3();
        let floor = Infinity;
        for (const i of fingers) {
          skin.getVertexPosition(i, vertex).applyMatrix4(skin.matrixWorld);
          floor = Math.min(floor, vertex.y);
        }
        expect(Math.abs(floor)).toBeLessThan(0.005);
      }
      // The cleats coast with the runner until the slide stops.
      const brace = sample(0.63);
      const change = sample(0.77);
      for (let i = 63; i <= 100; i++) {
        const feet = sample(i / 100);
        const support = i < 77 ? feet.trail : feet.lead;
        expect(support.distanceTo(i < 77 ? brace.trail : change.lead)).toBeLessThan(0.01);
        const gaze = group.getObjectByName("head")!.getWorldDirection(new Vector3());
        expect(gaze.y).toBeLessThan(0.18);
        if (i === 69) expect(feet.lead.y - support.y).toBeGreaterThan(0.06);
        if (i === 84) expect(feet.trail.y - support.y).toBeGreaterThan(0.06);
      }
      expect(sample(0.63)).toEqual(brace);
      actor.dispose();
    } finally {
      factory.dispose();
    }
  },
);

it.each(["R", "L"] as const)(
  "slides under a low liner and protects the ball with the %s thrower's glove",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const base = event(game, game, { kind: "flyout", contact: "line" });
    const play = Array.from({ length: 120 }, (_, pitchKey) => ({
      ...base,
      after: { ...base.after, pitchKey },
    })).find((item) => assignments(item)[0].motion === "slide")!;
    const { player, catchAt } = assignments(play)[0];
    player.handedness = handedness;
    const actor = factory.createCharacter({
      role: "fielder",
      id: player.id,
      name: "Fielder",
      number: 8,
      color: "#114477",
      handedness,
    });
    const joint = (name: string) =>
      actor.group.getObjectByName(name)!.getWorldPosition(new Vector3());
    const sample = (p: number) => {
      const frame = sampleBroadcastPlay(play, p);
      const fielder = frame.players.find((a) => a.id === player.id)!;
      actor.group.position.fromArray(fielder.position);
      actor.group.rotation.y = fielder.heading;
      actor.setAnimation(
        fielder.motion,
        fielder.motionProgress,
        fielder.hands,
        fielder.strideWeight,
        fielder.defense,
      );
      if (p >= catchAt) {
        expect(fielder.hands?.holding).toBe("glove");
        expect(
          new Vector3(...actor.ballPosition!()!).distanceTo(new Vector3(...frame.ball)),
          "held " + p,
        ).toBeLessThan(0.008);
      } else expect(fielder.hands?.holding).toBeUndefined();
      return fielder;
    };
    try {
      const approach = sample(0.61);
      expect(joint("hips").y).toBeGreaterThan(0.61);
      const catchFrame = sample(catchAt);
      expect(catchFrame.motion).toBe("slide");
      expect(distanceXZ(approach.position, catchFrame.position)).toBeGreaterThan(1.1);
      expect(joint("hips").y).toBeLessThan(0.24);
      const lead = handedness === "R" ? "left" : "right";
      const trail = handedness === "R" ? "right" : "left";
      expect(joint(lead + "Foot").distanceTo(joint("hips"))).toBeGreaterThan(0.7);
      expect(joint(trail + "Foot").distanceTo(joint("hips"))).toBeLessThan(0.65);
      const slide = sample(0.71);
      expect(distanceXZ(slide.position, catchFrame.position)).toBeGreaterThan(0.25);
      for (let i = 72; i <= 97; i++) sample(i / 100);
      expect(joint("hips").y).toBeGreaterThan(0.76);
      expect(sample(catchAt).hands?.glove).toEqual(catchFrame.hands?.glove);
    } finally {
      actor.dispose();
      factory.dispose();
    }
  },
);
