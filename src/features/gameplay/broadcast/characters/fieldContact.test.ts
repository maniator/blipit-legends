import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { Scene, type SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { type BroadcastPlay, createBroadcastSnapshot, sampleBroadcastPlay } from "../model";
import { BASES } from "../model/field";
import { sampleBall } from "../model/trajectory";
import { ActorPool } from "../renderer/actorPool";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["L", "R"] as const)(
  "connects %s-handed fielders to pickups, throws and catches on the skinned rig",
  async (side) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const scene = new Scene();
    const pool = new ActorPool(scene, factory);
    const before = createBroadcastSnapshot({
      ...createFreshGameState(["a", "b"]),
      baseLayout: [1, 0, 0],
      baseRunnerIds: ["test", null, null],
    });
    for (const player of before.players) player.handedness = side;
    const base: BroadcastPlay = {
      eventKey: "test",
      before,
      after: before,
      kind: "double-play",
      forceBase: 2,
      contact: "ground",
      swung: true,
      intentionalWalk: false,
      halfChanged: false,
      walkOff: false,
    };
    const sample = (play: BroadcastPlay, p: number, holding: "glove" | "throwing") => {
      const frame = sampleBroadcastPlay(play, p);
      const owner = frame.players.findIndex((player) => player.hands?.holding === holding);
      expect(owner, play.kind + " " + p).toBeGreaterThanOrEqual(0);
      expect(frame.players.filter((player) => player.hands?.holding)).toHaveLength(1);
      const ball = new Vector3(...pool.update(frame, 0));
      expect(
        ball.distanceTo(new Vector3(...sampleBall(play, p))),
        play.kind + " " + p,
      ).toBeLessThan(0.008);
      const glove = scene.children[owner].getObjectByName(
        holding === "glove" ? "fieldingGlove" : "throwingPalm",
      )!;
      const local =
        holding === "glove" ? new Vector3(0, 0.105, 0.083) : new Vector3(0, 0.099, 0.055);
      expect(glove.localToWorld(local).distanceTo(ball)).toBeLessThan(0.001);
      if (play.kind === "double-play" && (p === 0.82 || p === 0.955 || p === 0.97)) {
        const bag = new Vector3(...BASES[p === 0.82 ? 2 : 1]);
        const feet = ["leftFoot", "rightFoot"].map((name) =>
          scene.children[owner].getObjectByName(name)!.getWorldPosition(new Vector3()),
        );
        expect(Math.min(...feet.map((foot) => foot.distanceTo(bag)))).toBeLessThan(0.23);
      }
      return { frame, ball, owner: frame.players[owner] };
    };
    try {
      const field = sample(base, 0.69, "glove");
      expect(field.ball.y).toBeLessThan(0.4);
      expect(sample(base, 0.745, "throwing").owner.id).toBe(field.owner.id);
      const turn = sample(base, 0.82, "glove");
      expect(turn.owner.id).not.toBe(field.owner.id);
      expect(sample(base, 0.88, "throwing").owner.id).toBe(turn.owner.id);
      const first = sample(base, 0.955, "glove");
      const hitter = first.frame.players.findIndex((player) => player.role === "batter");
      for (const foot of ["leftFoot", "rightFoot"]) {
        const cleat = scene.children[hitter].getObjectByName(foot)!.getWorldPosition(new Vector3());
        expect(cleat.distanceTo(new Vector3(...BASES[1]))).toBeGreaterThan(0.65);
      }
      expect(sample(base, 0.97, "glove").owner.id).toBe(first.owner.id);
      expect(first.owner.id).not.toBe(turn.owner.id);
      expect(first.owner.id).not.toBe(field.owner.id);
      for (const p of [0.67, 0.69, 0.7109, 0.745, 0.82, 0.8428, 0.88, 0.955, 0.97]) {
        const start = new Vector3(...sampleBall(base, p - 0.000001));
        const end = new Vector3(...sampleBall(base, p + 0.000001));
        expect(end.distanceTo(start), String(p)).toBeLessThan(0.003);
      }
      for (const contact of ["pop", "line", "deep", "fly"] as const) {
        const play: BroadcastPlay = { ...base, kind: "flyout", contact, forceBase: undefined };
        const out = sample(play, 0.67, "glove");
        if (contact === "line") {
          expect(out.owner.motion).toBe("dive");
          // Verify that recovery keeps the physical pocket on the ball for
          // both arm orientations, including the descent and push-up.
          for (const time of [0.71, 0.75, 0.81, 0.85, 0.89, 0.93, 0.97])
            sample(play, time, "glove");
          const actor = scene.children[out.frame.players.indexOf(out.owner)];
          const free = side === "R" ? "right" : "left";
          const lead = side === "R" ? "left" : "right";
          const joint = (key: string) =>
            actor.getObjectByName(key)!.getWorldPosition(new Vector3());
          // Brace on the bare hand as the glove stays clear of the turf.
          sample(play, 0.72, "glove");
          const hand = joint(free + "Hand");
          expect(hand.y).toBeLessThan(0.07);
          expect(joint(free + "Finger3_2").distanceTo(hand)).toBeGreaterThan(0.13);
          actor.updateMatrixWorld(true);
          const v = new Vector3();
          for (const name of ["Footwear", "Skin"]) {
            const mesh = actor.getObjectByName(name) as SkinnedMesh;
            let floor = Infinity;
            for (let i = 0; i < mesh.geometry.attributes.position.count; i++)
              floor = Math.min(
                floor,
                mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).y,
              );
            expect(Math.abs(floor), name + " in contact with the grass").toBeLessThan(0.012);
          }
          sample(play, 0.75, "glove");
          expect(joint(free + "Hand").distanceTo(hand)).toBeLessThan(0.055);
          expect(joint(free + "UpperArm").y).toBeGreaterThan(hand.y + 0.32);
          // Bring the opposite foot under the body, then extend the knee.
          sample(play, 0.81, "glove");
          const knee = joint(lead + "Shin");
          const thigh = joint(lead + "Thigh").sub(knee);
          const shin = joint(lead + "Foot").sub(knee);
          expect(thigh.angleTo(shin)).toBeLessThan(Math.PI / 2);
          expect(joint(free + "Shin").y).toBeLessThan(0.17);
          expect(joint(lead + "Foot").y).toBeLessThan(0.13);
          const hips = joint("hips").y;
          sample(play, 0.94, "glove");
          expect(joint("hips").y).toBeGreaterThan(hips + 0.28);
        }
        if (contact === "deep") expect(out.owner.motion).toBe("jump");
        sample(play, 0.79, "glove");
      }
      for (const contact of ["ground", "line"] as const) {
        const play: BroadcastPlay = { ...base, kind: "single", contact, forceBase: undefined };
        expect(sampleBall(play, 0.67)[1]).toBeLessThan(0.06);
        sample(play, contact === "ground" ? 0.82 : 0.87, "glove");
      }
      const steal: BroadcastPlay = {
        ...base,
        kind: "caught-stealing",
        forceBase: undefined,
        stealBase: 2,
      };
      sample(steal, 0.85, "glove");
      const tag = sample(steal, 0.945, "glove");
      const runner = scene.children[tag.frame.players.findIndex((p) => p.role === "runner")];
      const limb = (joint: string) =>
        runner
          .getObjectByName((side === "L" ? "right" : "left") + joint)!
          .getWorldPosition(new Vector3());
      const bag = new Vector3(...BASES[2]);
      expect(limb("Foot").distanceTo(bag)).toBeGreaterThan(1.55);
      // The bag measures 457 mm across. A caught runner's fingers must
      // remain short of its near edge, even at ground level.
      const fingers = limb("Finger3_2");
      expect(Math.hypot(fingers.x - bag.x, fingers.z - bag.z)).toBeGreaterThan(0.27);
      expect(tag.ball.distanceTo(limb("Hand"))).toBeLessThan(0.2);
      sample({ ...steal, kind: "steal" }, 0.85, "glove");
      expect(limb("Finger3_2").distanceTo(bag)).toBeLessThan(0.18);
      expect(limb("Foot").distanceTo(bag)).toBeGreaterThan(1.55);
    } finally {
      pool.dispose();
      factory.dispose();
    }
  },
);
