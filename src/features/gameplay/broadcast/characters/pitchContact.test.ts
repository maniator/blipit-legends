import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { Scene, Vector3 } from "three";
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
    return {
      ball: new Vector3(...frame.ball),
      pitcherHand: hand(pitcher),
      catcherHand: hand(catcher),
      catcherMitt: mitt(catcher),
      pitcherMitt: mitt(pitcher),
    };
  }
  return {
    sample,
    play,
    dispose: () => {
      pool.dispose();
      factory.dispose();
    },
  };
}

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

describe.each(["L", "R"] as const)("%s throwing side on the actual GLB skeleton", (handedness) => {
  it("keeps the baseball in the pitcher's hand through delivery and catches the return", async () => {
    const { sample, dispose } = await plate(handedness, "player-42");
    try {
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
  it.each(["player-42", "short", "long", "A", "Wild"])(
    "lands all takes and swinging misses in %s's mitt",
    async (id) => {
      const { sample, play, dispose } = await plate(handedness, id);
      try {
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
