import { Line3, Scene, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { PITCH_CONTACT, sampleBattery } from "../model/battery";
import { sampleBroadcastPlay } from "../model/movement";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { ActorPool } from "../renderer/actorPool";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["L", "R"] as const)(
  "clears the full %s bat on a miss and lands inside the real catcher pocket",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const scene = new Scene();
    const pool = new ActorPool(scene, factory);
    let min = Infinity,
      max = 0,
      most = "",
      least = "";
    try {
      for (const pitchType of ["curveball", "fastball", "slider", "changeup"] as const) {
        for (let pitchKey = 1; pitchKey <= 24; pitchKey++) {
          const play = event({ ...game, pitchKey }, game, {
            kind: "swinging-strike",
            swung: true,
            pitchType,
          });
          const hitter = play.before.players.find((a) => a.role === "batter")!;
          hitter.handedness = handedness;
          hitter.position[0] = handedness === "R" ? 0.87 : -0.87;
          hitter.heading = handedness === "R" ? -Math.PI / 2 : Math.PI / 2;
          const label = pitchType + " " + pitchKey;
          const { crossing } = sampleBattery(play, 0);
          const sample = (p: number) => {
            const frame = sampleBroadcastPlay(play, p);
            frame.players = frame.players.filter(
              (a) => a.role === "batter" || a.role === "catcher",
            );
            const rendered = pool.update(frame, 0);
            return { position: new Vector3(...rendered), ball: new Vector3(...frame.ball) };
          };
          const { position, ball } = sample(PITCH_CONTACT);
          if (position.distanceTo(ball) > max) {
            max = position.distanceTo(ball);
            most = label + " " + ball.toArray() + " " + position.toArray();
          }
          // Sweep around contact in roughly one-millisecond intervals on
          // four lanes per pitch type. Check the mitt on all 24.
          if (pitchKey > 4) continue;
          for (let i = -30; i <= 6; i++) {
            const { position } = sample(crossing + i * 0.00042);
            const bat = scene.getObjectByName("baseballBat")!;
            const axis = new Line3(
              bat.getWorldPosition(new Vector3()),
              bat.localToWorld(new Vector3(0, 0.837, 0)),
            );
            const gap = axis
              .closestPointToPoint(position, true, new Vector3())
              .distanceTo(position);
            if (gap < min) {
              min = gap;
              least = label + " " + i;
            }
          }
        }
      }
      expect(max, most).toBeLessThan(0.01);
      expect(min, least).toBeGreaterThan(0.069);
    } finally {
      pool.dispose();
      factory.dispose();
    }
  },
);
