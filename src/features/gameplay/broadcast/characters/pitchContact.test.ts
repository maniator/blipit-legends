import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { Scene, type SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  type BroadcastPlay,
  createBroadcastSnapshot,
  PITCH_CONTACT,
  RELEASE,
  sampleBroadcastPlay,
} from "../model";
import { ActorPool } from "../renderer/actorPool";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

async function plate(handedness: "L" | "R", id: string) {
  const state = createFreshGameState(["away", "home"]);
  const before = createBroadcastSnapshot(state);
  const players = before.players.filter((p) => p.role === "pitcher" || p.role === "catcher");
  for (const p of players) {
    p.handedness = handedness;
    p.id = id + "-" + p.role;
  }
  before.players = players;
  const play: BroadcastPlay = {
    before,
    after: before,
    kind: "called-strike",
    contact: "fly",
    pitchType: "fastball",
    swung: false,
    intentionalWalk: false,
    walkOff: false,
    halfChanged: false,
    eventKey: "test",
  };
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const scene = new Scene();
  const factory = await loadCharacterFactory();
  const pool = new ActorPool(scene, factory);
  function sample(p: number) {
    const frame = sampleBroadcastPlay(play, p);
    pool.update(frame, 0);
    const [pitcher, catcher] = scene.children;
    const side = handedness === "L" ? "left" : "right";
    const hand = (actor: typeof pitcher) =>
      actor.getObjectByName(side + "Finger3_1")!.getWorldPosition(new Vector3());
    const mitt = (actor: typeof pitcher) =>
      actor.getObjectByName("fieldingGlove")!.localToWorld(new Vector3(0, 0.105, 0.083));
    const wristFlexion = (actor: typeof pitcher) => {
      const wrist = actor.getObjectByName(side + "Hand")!.getWorldPosition(new Vector3());
      const elbow = actor.getObjectByName(side + "Forearm")!.getWorldPosition(new Vector3());
      return hand(actor).sub(wrist).angleTo(wrist.sub(elbow));
    };
    return {
      ball: new Vector3(...frame.ball),
      palm: pitcher.getObjectByName("throwingPalm")!.localToWorld(new Vector3(0, 0.099, 0.055)),
      leadFoot: pitcher
        .getObjectByName((side === "left" ? "right" : "left") + "Foot")!
        .getWorldPosition(new Vector3()),
      backFoot: pitcher.getObjectByName(side + "Foot")!.getWorldPosition(new Vector3()),
      flexion: [wristFlexion(pitcher), wristFlexion(catcher)],
      pitcherHand: hand(pitcher),
      catcherHand: hand(catcher),
      catcherMitt: mitt(catcher),
      pitcherMitt: mitt(pitcher),
    };
  }
  return {
    sample,
    play,
    get pitcher() {
      return scene.children[0];
    },
    dispose: () => {
      pool.dispose();
      factory.dispose();
    },
  };
}

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

describe.each(["L", "R"] as const)("%s throwing side on the actual GLB skeleton", (handedness) => {
  it("sweeps the released arm past the jersey and clears the glove during recovery", async () => {
    const fixture = await plate(handedness, "player-42");
    try {
      const side = handedness === "R" ? "right" : "left";
      const point = new Vector3();
      const vertex = new Vector3();
      let clearance = 1;
      for (let i = 20; i <= 50; i++) {
        const frame = fixture.sample(i / 100);
        const pitcher = fixture.pitcher;
        pitcher.updateMatrixWorld(true);
        const elbow = pitcher.getObjectByName(side + "Forearm")!.getWorldPosition(new Vector3());
        const wrist = pitcher.getObjectByName(side + "Hand")!.getWorldPosition(new Vector3());
        const jersey = pitcher.getObjectByName("Uniform") as SkinnedMesh;
        const uv = jersey.geometry.getAttribute("uv");
        for (let j = 0; j < uv.count; j++) {
          // Front and back jersey panels in the uniform atlas, excluding the sleeves.
          if (uv.getX(j) * 512 >= 369 || uv.getY(j) * 512 >= 170) continue;
          jersey.getVertexPosition(j, vertex).applyMatrix4(jersey.matrixWorld);
          for (let k = 0; k <= 6; k++) {
            point.lerpVectors(elbow, wrist, k / 6);
            clearance = Math.min(clearance, vertex.distanceToSquared(point));
          }
        }
        expect(frame.flexion[0]).toBeLessThan(Math.PI / 2);
        expect(frame.pitcherHand.distanceTo(frame.pitcherMitt)).toBeGreaterThan(0.12);
      }
      expect(Math.sqrt(clearance)).toBeGreaterThan(0.052);
    } finally {
      fixture.dispose();
    }
  });
  it("hides the pitch in the mitt until the hands separate", async () => {
    const { sample, dispose } = await plate(handedness, "player-42");
    try {
      for (const p of [0, 0.03, 0.065]) {
        const { pitcherMitt, palm, ball } = sample(p);
        expect(palm.distanceTo(ball)).toBeLessThan(0.008);
        expect(pitcherMitt.distanceTo(ball)).toBeLessThan(0.008);
      }
      expect(sample(0.11).pitcherMitt.distanceTo(sample(0.11).ball)).toBeGreaterThan(0.3);
    } finally {
      dispose();
    }
  });
  it("plants the stride foot through release and shortens the leg kick from the stretch", async () => {
    const { sample, play, dispose } = await plate(handedness, "player-42");
    try {
      const full = sample(0.09).leadFoot;
      for (const occupied of [false, true]) {
        if (occupied) {
          const runner = {
            ...play.before.players[0],
            id: "base",
            role: "runner" as const,
            base: 1,
          };
          play.before.players.push(runner);
          expect(sample(0.09).leadFoot.y).toBeLessThan(full.y - 0.07);
        }
        const foot = sample(RELEASE).leadFoot;
        for (const p of [0.19, 0.26, 0.32, 0.34, 0.4, 0.42]) {
          expect(sample(p).leadFoot.distanceTo(foot)).toBeLessThan(0.012);
        }
        const rubber = sample(0.6).backFoot;
        for (const p of [0.45, 0.46, 0.48, 0.5, 0.52])
          expect(sample(p).backFoot.distanceTo(rubber)).toBeLessThan(0.012);
        expect(sample(0.48).leadFoot.y).toBeGreaterThan(foot.y + 0.08);
      }
    } finally {
      dispose();
    }
  });
  it("keeps the baseball in the pitcher's hand through delivery and catches the return", async () => {
    const { sample, dispose } = await plate(handedness, "player-42");
    try {
      for (const p of [0, 0.075, 0.16, 0.35, 0.4, 0.505, 0.6, 0.655, 0.78, 0.91]) {
        for (const radians of sample(p).flexion)
          expect(radians, String(p)).toBeLessThan(Math.PI * 0.5);
      }
      for (const p of [0, 0.06, 0.1, 0.145, RELEASE]) {
        const frame = sample(p);
        expect(frame.pitcherHand.distanceTo(frame.ball), String(p)).toBeLessThan(0.085);
      }
      expect(sample(RELEASE).ball.x * (handedness === "L" ? -1 : 1)).toBeGreaterThan(0.12);
      expect(sample(0.34).ball.z).toBeGreaterThan(0);
      const receiving = sample(PITCH_CONTACT);
      expect(receiving.ball.z).toBeLessThan(-0.6);
      const settled = sample(0.4);
      expect(settled.ball.z).toBeLessThan(receiving.ball.z - 0.035);
      expect(settled.catcherMitt.distanceTo(settled.ball)).toBeLessThan(0.008);
      const transfer = sample(0.6);
      expect(transfer.catcherHand.distanceTo(transfer.ball)).toBeLessThan(0.085);
      expect(sample(0.8).ball.z).toBeGreaterThan(5);
      for (const p of [0.9, 0.91, 0.96, 0.999]) {
        const frame = sample(p);
        expect(frame.pitcherMitt.distanceTo(frame.ball), String(p)).toBeLessThan(0.008);
      }
      expect(sample(0.4)).toEqual(settled);
    } finally {
      dispose();
    }
  });
  it.each(["player-42", "short", "long", "A", "Wild", "actor-45", "actor-126"])(
    "lands all takes and swinging misses in %s's mitt",
    async (id) => {
      const { sample, play, dispose } = await plate(handedness, id);
      try {
        if (id.startsWith("actor-")) {
          play.before.players.push({
            ...play.before.players[0],
            id: "base",
            role: "runner",
            base: 1,
          });
        }
        let largest = 0,
          worst = 0;
        for (let index = 0; index <= 132; index++) {
          const p = (RELEASE * index) / 132;
          const frame = sample(p);
          const error = frame.palm.distanceTo(frame.ball);
          if (error > largest) {
            largest = error;
            worst = p;
          }
        }
        expect(largest, id + " worst at " + worst).toBeLessThan(0.008);
        for (const p of [0.095, 0.125, 0.135, 0.138, 0.14, 0.15, RELEASE]) {
          const { palm, ball } = sample(p);
          expect(palm.distanceTo(ball), id + " " + p).toBeLessThan(0.008);
        }
        for (const kind of [
          "called-strike",
          "swinging-strike",
          "strikeout",
          "ball",
          "walk",
        ] as const) {
          play.kind = kind;
          play.swung = kind === "swinging-strike";
          for (const pitchType of ["slider", "curveball", "changeup", "fastball"] as const) {
            play.pitchType = pitchType;
            const frame = sample(PITCH_CONTACT);
            expect(frame.catcherMitt.distanceTo(frame.ball), kind + " " + pitchType).toBeLessThan(
              0.008,
            );
          }
        }
      } finally {
        dispose();
      }
    },
  );
});
