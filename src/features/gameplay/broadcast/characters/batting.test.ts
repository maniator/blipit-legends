import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { Line3, Scene, SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
  type BroadcastPlay,
  createBroadcastSnapshot,
  PITCH_CONTACT,
  sampleBroadcastPlay,
} from "../model";
import { ActorPool } from "../renderer/actorPool";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["L", "R"] as const)(
  "keeps %s hitter's hands on a swinging bat and brings the barrel to contact only on batted plays",
  async (side) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const scene = new Scene();
    const pool = new ActorPool(scene, factory);
    try {
      for (const id of ["short", "A", "Z", "alpha", "player-42"]) {
        const state = createFreshGameState(["a", "b"]);
        state.gameInstanceId = "barrel-contact";
        state.lineupOrder = [[id], []];
        state.handednessByTeam = [{ [id]: side }, {}];
        const before = createBroadcastSnapshot(state);
        before.players = before.players.filter((p) => p.role === "batter");
        expect(before.players[0].handedness).toBe(side);
        const play: BroadcastPlay = {
          eventKey: "test",
          before,
          after: before,
          kind: "single",
          contact: "line",
          swung: true,
          intentionalWalk: false,
          halfChanged: false,
          walkOff: false,
        };
        const sample = (p: number) => {
          const frame = sampleBroadcastPlay(play, p);
          pool.update(frame, 0);
          const bat = scene.getObjectByName("baseballBat")!;
          const barrel = bat.localToWorld(new Vector3(0, 0.68, 0));
          const hands = ["left", "right"].map((side) => {
            // The sideline coaches also have hands. Measure the fingers
            // of the character carrying this bat, independent of draw order.
            const finger = bat.parent!.getObjectByName(side + "Finger3_1")!;
            return bat.worldToLocal(finger.getWorldPosition(new Vector3()));
          });
          const release = frame.players.find((p) => p.role === "batter")?.hands?.boxExit?.airborne;
          return { barrel, ball: new Vector3(...frame.ball), hands, release };
        };
        for (const p of [0, 0.16, 0.27, 0.315, 0.345, 0.36, 0.37, 0.385, 0.4, 0.43]) {
          const { hands, release } = sample(p);
          if (p === 0.43) {
            expect(release).toBeGreaterThan(0);
            for (const finger of hands) expect(finger.length()).toBeGreaterThan(0.12);
            continue;
          }
          expect(release ?? -1).toBeLessThan(0);
          for (const finger of hands) {
            expect(Math.hypot(finger.x, finger.z), id + " " + p).toBeLessThan(0.095);
            expect(finger.y).toBeGreaterThan(-0.03);
            expect(finger.y).toBeLessThan(0.25);
          }
        }
        for (const kind of ["single", "foul", "groundout", "flyout"] as const) {
          play.kind = kind;
          play.bunt = kind === "groundout";
          const { barrel, ball } = sample(PITCH_CONTACT);
          expect(barrel.distanceTo(ball)).toBeCloseTo(0.069, 2);
        }
        play.bunt = false;
        play.kind = "swinging-strike";
        for (const p of [0.344, 0.347, 0.35, 0.353, 0.36]) {
          const { barrel, ball } = sample(p);
          expect(barrel.distanceTo(ball)).toBeGreaterThan(0.12);
        }
      }
    } finally {
      pool.dispose();
      factory.dispose();
    }
  },
);

it.each(["R", "L"] as const)(
  "keeps a %s hitter connected to the handle across the high and low outside corners",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const sign = handedness === "R" ? 1 : -1;
    const actor = factory.createCharacter({
      id: "A",
      role: "batter",
      name: "Sam Taylor",
      number: 42,
      color: "#244469",
      handedness,
    });
    try {
      const bone = (name: string) => actor.group.getObjectByName(name)!;
      const bat = bone("baseballBat");
      actor.group.position.set(sign * 0.87, 0, -0.03);
      actor.group.rotation.y = (-sign * Math.PI) / 2;
      for (const height of [0.78, 1.19]) {
        const location: [number, number, number] = [-0.162 * sign, height, 0.22 - 0.162 * 0.51];
        for (const approach of ["drive", "contact", "protect"] as const) {
          for (const motion of ["swing", "bunt", "miss"] as const) {
            for (const t of [0.45, 0.51, 0.54, 0.57, 0.6, 0.635]) {
              actor.setAnimation(motion, t, { hitting: { location, approach } });
              actor.group.updateMatrixWorld(true);
              const label = [motion, height, approach, t].join(" ");
              for (const side of ["left", "right"]) {
                const finger = bat.worldToLocal(
                  bone(side + "Finger3_1").getWorldPosition(new Vector3()),
                );
                expect(Math.hypot(finger.x, finger.z), label).toBeLessThan(0.07);
                expect(finger.y, label).toBeGreaterThan(0);
                expect(finger.y, label).toBeLessThan(motion === "bunt" ? 0.26 : 0.18);
              }
              if (t === 0.54) {
                const barrel = bat.localToWorld(new Vector3(0, 0.68, 0));
                const gap = barrel.distanceTo(new Vector3(...location));
                if (motion === "miss") expect(gap, label).toBeGreaterThan(0.12);
                else expect(gap, label).toBeCloseTo(0.069, 3);
              }
            }
          }
        }
      }
    } finally {
      actor.dispose();
      factory.dispose();
    }
  },
);

it.each(["R", "L"] as const)(
  "keeps both elbows outside the shirt and the bat clear of a %s hitter's head on recovery",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      const sign = handedness === "R" ? 1 : -1;
      const actor = factory.createCharacter({
        id: sign === 1 ? "player-42" : "short",
        role: "batter",
        name: "Sam Taylor",
        number: 42,
        color: "#244469",
        handedness,
      });
      actor.group.position.set(sign * 0.87, 0, -0.03);
      actor.group.rotation.y = (-sign * Math.PI) / 2;
      const bone = (name: string) => actor.group.getObjectByName(name)!;
      const bat = bone("baseballBat");
      const cloth = bone("Uniform") as SkinnedMesh;
      const uv = cloth.geometry.attributes.uv;
      const torso = Array.from({ length: uv.count }, (_, i) => i).filter(
        (i) => uv.getX(i) * 512 < 369 && uv.getY(i) * 512 < 170,
      );
      for (const action of ["swing", "check", "bunt", "miss"] as const) {
        const elbows = new Map<string, Vector3>();
        for (let j = 0; j <= 50; j++) {
          actor.setAnimation(action, j / 50);
          actor.group.updateMatrixWorld(true);
          const label = action + " at " + j / 50;
          const skull = bone("head").localToWorld(new Vector3(0, 0.044, 0.034));
          const line = new Line3(
            bat.getWorldPosition(new Vector3()),
            bat.localToWorld(new Vector3(0, 0.84, 0)),
          );
          const closest = line.closestPointToPoint(skull, true, new Vector3());
          expect(closest.distanceTo(skull), label + " head").toBeGreaterThan(0.18);
          const surface =
            j % 5 === 0 || [24, 27, 36].includes(j)
              ? torso.map((i) =>
                  cloth.getVertexPosition(i, new Vector3()).applyMatrix4(cloth.matrixWorld),
                )
              : [];
          for (const side of ["left", "right"]) {
            const arm = bone(side + "Forearm").getWorldPosition(new Vector3());
            const wrist = bone(side + "Hand").getWorldPosition(new Vector3());
            const knuckle = bone(side + "Finger3_1").getWorldPosition(new Vector3());
            const flexion = wrist.clone().sub(arm).angleTo(knuckle.sub(wrist));
            expect(flexion, label + " " + side + " wrist").toBeLessThan(1.8);
            const previous = elbows.get(side);
            if (previous)
              expect(arm.distanceTo(previous), label + " " + side + " elbow step").toBeLessThan(
                0.13,
              );
            elbows.set(side, arm);
            if (surface.length) {
              for (const p of [arm, arm.clone().lerp(wrist, 0.45)]) {
                const gap = Math.min(...surface.map((v) => p.distanceTo(v)));
                expect(gap, label + " " + side + " arm clearance").toBeGreaterThan(0.046);
              }
            }
          }
        }
      }
    } finally {
      factory.dispose();
    }
  },
);

it.each(["L", "R"] as const)(
  "wraps a %s hitter's batting gloves around the wooden handle at setup and contact",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      const actor = factory.createCharacter({
        id: "player-42",
        role: "batter",
        name: "Sam Taylor",
        number: 42,
        color: "#244469",
        handedness,
      });
      const sign = handedness === "R" ? 1 : -1;
      actor.group.position.set(sign * 0.87, 0, -0.03);
      actor.group.rotation.y = (-sign * Math.PI) / 2;
      const skin = actor.group.getObjectByName("Skin") as SkinnedMesh;
      const bat = actor.group.getObjectByName("baseballBat")!;
      const { skinIndex, skinWeight } = skin.geometry.attributes;
      const fingers = skin.skeleton.bones.flatMap((bone, idx) => {
        if (!/Finger[1-5]_2$/.test(bone.name)) return [];
        const vertices = [];
        for (let i = 0; i < skinWeight.count; i++)
          if (skinIndex.getX(i) === idx && skinWeight.getX(i) > 0.7) vertices.push(i);
        return [{ bone, vertices }];
      });
      expect(fingers.length).toBe(10);
      for (const p of [0, 0.48, 0.54, 0.68, 0.88]) {
        actor.setAnimation("swing", p);
        actor.group.updateMatrixWorld(true);
        for (const { bone, vertices } of fingers) {
          const { name } = bone;
          let nearest = Infinity;
          const v = new Vector3();
          const joint = bat.worldToLocal(bone.getWorldPosition(new Vector3()));
          const tip = joint.clone();
          for (const i of vertices) {
            bat.worldToLocal(skin.localToWorld(skin.getVertexPosition(i, v)));
            nearest = Math.min(nearest, Math.hypot(v.x, v.z));
            if (v.distanceToSquared(joint) > tip.distanceToSquared(joint)) tip.copy(v);
          }
          const wrist = actor.group.getObjectByName(
            name.startsWith("left") ? "leftHand" : "rightHand",
          )!;
          const palm = wrist
            .getWorldPosition(new Vector3())
            .lerp(bone.parent!.getWorldPosition(new Vector3()), 0.7);
          bat.worldToLocal(palm);
          // The fingertips must reach the opposite side of the cylinder,
          // rather than folding back through the palm behind the handle.
          expect(tip.x * palm.x + tip.z * palm.z, name + " at " + p).toBeLessThan(0);
          if (name.endsWith("Finger1_2")) {
            // Both thumbs oppose the fingers across their own piece of handle.
            const center = name.startsWith(handedness === "R" ? "left" : "right") ? 0.055 : 0.14;
            expect(Math.abs(tip.y - center), name + " at " + p).toBeLessThan(0.015);
            expect(nearest, name + " at " + p).toBeGreaterThan(0.01);
          }
          expect(nearest, name + " at " + p).toBeLessThan(0.022);
          expect(nearest, name + " at " + p).toBeGreaterThan(0.006);
        }
      }
    } finally {
      factory.dispose();
    }
  },
);

it("keeps the masked umpire in the slot, rising for the call after the pitch", async () => {
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  const scene = new Scene();
  const pool = new ActorPool(scene, factory);
  const before = createBroadcastSnapshot(createFreshGameState(["a", "b"]));
  before.players = before.players.filter((p) => p.role === "umpire");
  const play: BroadcastPlay = {
    eventKey: "test",
    before,
    after: before,
    kind: "called-strike",
    contact: "fly",
    swung: false,
    intentionalWalk: false,
    halfChanged: false,
    walkOff: false,
  };
  const head = (p: number) => {
    pool.update(sampleBroadcastPlay(play, p), 0);
    return scene.getObjectByName("head")!.getWorldPosition(new Vector3());
  };
  try {
    const ready = head(0.35);
    expect(Math.abs(ready.x)).toBeGreaterThan(0.22);
    expect(ready.y).toBeLessThan(1.55);
    expect(head(0.485).y).toBeGreaterThan(ready.y + 0.1);
    expect(scene.getObjectByName("faceGuard")).toBeDefined();
    const wrist = (side: string) =>
      scene.getObjectByName(side + "Hand")!.getWorldPosition(new Vector3()).y;
    expect(wrist("right")).toBeGreaterThan(wrist("left") + 0.26);
    expect(head(0.765).y).toBeCloseTo(ready.y);
    play.kind = "foul";
    const foul = head(0.835);
    for (const side of ["right", "left"]) expect(wrist(side)).toBeGreaterThan(foul.y);
  } finally {
    pool.dispose();
    factory.dispose();
  }
});
