import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { Scene, Vector3 } from "three";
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
            const finger = scene.getObjectByName(side + "Finger3_1")!;
            return bat.worldToLocal(finger.getWorldPosition(new Vector3()));
          });
          return { barrel, ball: new Vector3(...frame.ball), hands };
        };
        for (const p of [0, 0.16, 0.27, 0.315, 0.345, 0.36, 0.4, 0.43]) {
          const { hands } = sample(p);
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
    expect(head(0.765).y).toBeGreaterThan(ready.y + 0.1);
    expect(scene.getObjectByName("faceGuard")).toBeDefined();
    const wrist = (side: string) =>
      scene.getObjectByName(side + "Hand")!.getWorldPosition(new Vector3()).y;
    expect(wrist("right")).toBeGreaterThan(wrist("left") + 0.26);
    play.kind = "foul";
    const foul = head(0.835);
    for (const side of ["right", "left"]) expect(wrist(side)).toBeGreaterThan(foul.y);
  } finally {
    pool.dispose();
    factory.dispose();
  }
});
