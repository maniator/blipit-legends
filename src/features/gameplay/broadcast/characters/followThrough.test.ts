import type { State } from "@feat/gameplay/context/gameStateTypes";
import { Scene, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
  broadcastElapsedAtProgress,
  broadcastProgressAtElapsed,
  PITCH_CONTACT,
  sampleBroadcastPlay,
} from "../model";
import { sampleBattery } from "../model/battery";
import { leaveBox } from "../model/postContact";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { BROADCAST_REALISTIC_PACE_MS as pace } from "../pacingConstants";
import { ActorPool } from "../renderer/actorPool";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["R", "L"] as const)(
  "carries a %s hitter's barrel through a liner before the cut to the field",
  async (side) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const scene = new Scene();
    const pool = new ActorPool(scene, factory);
    try {
      const state: State = { ...game, handednessByTeam: [{ a0: side }, {}] };
      const play = event(state, state, { kind: "flyout", contact: "line" });
      play.before.players = play.before.players.filter((p) => p.role === "batter");
      const sample = (progress: number) => {
        const frame = sampleBroadcastPlay(play, progress);
        pool.update(frame, 0);
        const bat = scene.getObjectByName("baseballBat")!;
        const barrel = bat.localToWorld(new Vector3(0, 0.68, 0));
        return { barrel, ball: new Vector3(...frame.ball) };
      };
      const at = broadcastElapsedAtProgress(pace, play, PITCH_CONTACT);
      const contact = sample(PITCH_CONTACT);
      expect(contact.barrel.distanceTo(contact.ball)).toBeCloseTo(0.069, 2);
      const barrelAt = (ms: number) =>
        sample(broadcastProgressAtElapsed(pace, play, at + ms)).barrel;
      const incoming = contact.barrel.clone().sub(barrelAt(-3)).divideScalar(0.003);
      const outgoing = barrelAt(3).sub(contact.barrel).divideScalar(0.003);
      expect(incoming.length()).toBeGreaterThan(16);
      expect(incoming.length()).toBeLessThan(32);
      expect(outgoing.distanceTo(incoming)).toBeLessThan(5);
      const after = sample(broadcastProgressAtElapsed(pace, play, at + 100));
      // Roughly one bat length of follow-through while the plate is still in view.
      const travel = after.barrel.distanceTo(contact.barrel);
      expect(travel).toBeGreaterThan(0.8);
      expect(travel).toBeLessThan(1.2);
      expect(sample(PITCH_CONTACT).barrel.distanceTo(contact.barrel)).toBeLessThan(0.001);
      const leaving = sampleBroadcastPlay(play, leaveBox(play.kind) + 0.001);
      expect(leaving.players.find((p) => p.role === "batter")?.motion).toBe("run");
    } finally {
      pool.dispose();
      factory.dispose();
    }
  },
);

it("preserves foul recovery, misses, and bunts", () => {
  for (const outcome of [
    { kind: "foul", swung: true },
    { kind: "swinging-strike", swung: true },
    { kind: "groundout", contact: "ground", bunt: true },
  ] as const) {
    const play = event(game, game, outcome);
    const batter = (p: number) =>
      sampleBroadcastPlay(play, p).players.find((player) => player.role === "batter")!;
    const { crossing } = sampleBattery(play, 0);
    if (play.kind === "swinging-strike") {
      expect(crossing).toBeLessThan(PITCH_CONTACT);
      expect(batter(PITCH_CONTACT).motionProgress).toBeGreaterThan(0.54);
    } else expect(crossing).toBe(PITCH_CONTACT);
    expect(batter(crossing).motionProgress).toBeCloseTo(0.54);
    const at = broadcastElapsedAtProgress(pace, play, crossing);
    if (play.bunt) expect(batter(0.42).motionProgress).toBeCloseTo(0.54 + 0.46 / 3);
    else
      expect(batter(broadcastProgressAtElapsed(pace, play, at + 100)).motionProgress).toBeCloseTo(
        0.665,
      );
    if (play.kind === "foul") expect(batter(0.54).motionProgress).toBeCloseTo(1);
  }
});
