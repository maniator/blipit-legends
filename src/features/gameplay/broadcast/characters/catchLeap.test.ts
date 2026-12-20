import { SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { PITCH_CONTACT } from "../model/actionClock";
import { assignments } from "../model/coverage";
import { sampleBroadcastPlay } from "../model/movement";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "../model/play";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { BROADCAST_REALISTIC_PACE_MS as pace } from "../pacingConstants";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

// 31415, pitch 91: the shortstop turned on two sliding shoes, then
// hovered 20 cm over the grass 800 ms after making the catch.
it.each(["R", "L"] as const)(
  "loads a cleat, jumps and lands on the field clock (%s)",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      for (const [pitchKey, contact, id, number] of [
        [91, "line", "p_fix_away_5", 94],
        [51, "deep", "p_fix_away_7", 56],
      ] as const) {
        const play = event(game, { ...game, pitchKey }, { kind: "flyout", contact });
        play.before.teams = ["LAK", "RIV"];
        const [a] = assignments(play);
        expect(a.motion).toBe("jump");
        Object.assign(a.player, { id, number, handedness });
        const actor = factory.createCharacter({ ...a.player, color: "#234567" });
        const g = actor.group;
        const shoe = g.getObjectByName("Footwear") as SkinnedMesh;
        const { position, skinIndex } = shoe.geometry.attributes;
        const point = new Vector3();
        const soles = ["leftFoot", "rightFoot"].map((name) => {
          const index = shoe.skeleton.bones.findIndex((b) => b.name === name);
          const studs = Array.from({ length: position.count }, (_, i) => i).filter(
            (i) =>
              skinIndex.getX(i) === index &&
              point.fromBufferAttribute(position, i).applyMatrix4(shoe.skeleton.boneInverses[index])
                .y < -0.08,
          );
          return { studs, held: new Map<number, Vector3>() };
        });
        const take = broadcastElapsedAtProgress(pace, play, a.catchAt);
        const sample = (dt: number) => {
          const p = dt === 0 ? a.catchAt : broadcastProgressAtElapsed(pace, play, take + dt);
          const frame = sampleBroadcastPlay(play, p);
          const f = frame.players.find((x) => x.id === a.player.id)!;
          g.position.fromArray(f.position);
          g.rotation.y = f.heading;
          actor.setAnimation(f.motion, f.motionProgress, f.hands, f.strideWeight, f.defense);
          g.updateMatrixWorld(true);
          let floor = Infinity,
            drift = 0;
          for (const sole of soles) {
            const down = new Map<number, Vector3>();
            for (const i of sole.studs) {
              shoe.getVertexPosition(i, point).applyMatrix4(shoe.matrixWorld);
              floor = Math.min(floor, point.y);
              if (point.y <= 0.003) down.set(i, point.clone());
            }
            if (down.size < 8) down.clear();
            for (const [i, here] of down) {
              const start = sole.held.get(i);
              if (start) {
                drift = Math.max(drift, Math.hypot(start.x - here.x, start.z - here.z));
                down.set(i, start);
              }
            }
            sole.held = down;
          }
          const hip = g.getObjectByName("hips")!.getWorldPosition(point).y;
          if (dt >= 0) {
            expect(f.hands?.holding).toBe("glove");
            expect(
              new Vector3(...actor.ballPosition!()!).distanceTo(new Vector3(...frame.ball)),
              String(dt),
            ).toBeLessThan(0.008);
          } else expect(f.hands?.holding).toBeUndefined();
          return { floor, drift, hip };
        };
        const start = broadcastElapsedAtProgress(pace, play, PITCH_CONTACT) - take;
        let slip = 0,
          flight = 0,
          floor = Infinity;
        for (let t = start; t < 800; t += 10) {
          const frame = sample(t);
          slip = Math.max(slip, frame.drift);
          floor = Math.min(floor, frame.floor);
          if (t >= -300 && frame.floor > 0.01) flight += 10;
        }
        expect(slip).toBeLessThan(0.025);
        expect(floor).toBeGreaterThan(-0.005);
        expect(flight).toBeGreaterThan(360);
        expect(flight).toBeLessThan(430);
        const launch = sample(-300);
        const takeoff = sample(-200);
        const top = sample(0);
        const land = sample(200);
        const loaded = sample(300);
        expect(launch.floor).toBeLessThan(0.01);
        expect(takeoff.hip - launch.hip).toBeGreaterThan(0.09);
        expect(top.floor).toBeGreaterThan(0.15);
        expect(top.hip - takeoff.hip).toBeCloseTo(0.196, 1);
        expect(land.hip).toBeCloseTo(takeoff.hip, 1);
        expect(land.hip - loaded.hip).toBeGreaterThan(0.09);
        expect(loaded.floor).toBeLessThan(0.01);
        sample(560);
        const side = handedness === "L" ? "left" : "right";
        const joint = (name: string) =>
          g.getObjectByName(side + name)!.getWorldPosition(new Vector3());
        const elbow = joint("Forearm");
        const arm = joint("UpperArm").sub(elbow);
        const wrist = joint("Hand");
        const pocket = new Vector3(...actor.ballPosition!()!);
        expect(wrist.distanceTo(pocket)).toBeLessThan(0.28);
        expect(wrist.distanceTo(pocket)).toBeGreaterThan(0.17);
        expect(arm.angleTo(wrist.sub(elbow))).toBeLessThan(2.3);
        expect(sample(0).hip).toBeCloseTo(top.hip, 6);
        actor.dispose();
      }
    } finally {
      factory.dispose();
    }
  },
);
