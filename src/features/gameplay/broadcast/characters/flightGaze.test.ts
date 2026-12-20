import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { PITCH_CONTACT } from "../model/battery";
import { assignments } from "../model/coverage";
import { sampleBroadcastPlay } from "../model/movement";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "../model/play";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { BROADCAST_REALISTIC_PACE_MS as pace } from "../pacingConstants";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["R", "L"] as const)(
  "tracks both shoulders through the last stride into a %s thrower's glove",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      // Pitch 20 formerly flipped the head 131 degrees in a single
      // 30 Hz frame. Pitch 35 reproduced it running back for a leap.
      for (const [key, contact, motion] of [
        [20, "deep", "catch"],
        [23, "deep", "catch"],
        [35, "deep", "jump"],
        [22, "pop", "catch"],
        [21, "line", "catch"],
      ] as const) {
        const play = event(game, { ...game, pitchKey: key }, { kind: "flyout", contact });
        play.before.teams = ["ct_fixture_away_00", "ct_fixture_home_00"];
        const [a] = assignments(play);
        expect(a.motion).toBe(motion);
        a.player.handedness = handedness;
        const actor = factory.createCharacter({ ...a.player, color: "#234567" });
        const g = actor.group;
        const head = g.getObjectByName("head")!;
        const chest = g.getObjectByName("upperChest")!;
        const glove = g.getObjectByName("fieldingGlove")!;
        const start = broadcastElapsedAtProgress(pace, play, PITCH_CONTACT);
        const take = broadcastElapsedAtProgress(pace, play, a.catchAt);
        const arm = handedness === "L" ? "left" : "right";
        const joint = (name: string) => g.getObjectByName(arm + name)!;
        const position = (name: string) => joint(name).getWorldPosition(new Vector3());
        let signaling = 0;
        const sample = (ms: number) => {
          const p = ms === take ? a.catchAt : broadcastProgressAtElapsed(pace, play, ms);
          const frame = sampleBroadcastPlay(play, p);
          const f = frame.players.find((x) => x.id === a.player.id)!;
          g.position.fromArray(f.position);
          g.rotation.y = f.heading;
          actor.setAnimation(f.motion, f.motionProgress, f.hands, f.strideWeight, f.defense);
          if (key === 20 && (f.defense?.signal ?? 0) > 0.85) {
            signaling++;
            const elbow = position("Forearm");
            const wrist = position("Hand");
            const angle = position("UpperArm").sub(elbow).angleTo(wrist.clone().sub(elbow));
            expect(angle).toBeLessThan(2.69);
            expect(wrist.y).toBeGreaterThan(position("UpperArm").y + 0.1);
            expect(joint("Finger2_1").quaternion.w).toBeGreaterThan(0.98);
          }
          const eye = head.getWorldDirection(new Vector3());
          const ray = new Vector3(...frame.ball).sub(head.getWorldPosition(new Vector3()));
          const turn = chest
            .getWorldDirection(new Vector3())
            .angleTo(g.getWorldDirection(new Vector3()));
          return { eye, error: eye.angleTo(ray), turn };
        };
        const label = contact + " " + key;
        const read = sample(start + 900);
        let previous = sample(start).eye;
        let worst = 0,
          jerk = 0,
          descent = 0,
          twist = 0;
        for (let i = -Math.floor((take - start) * 0.03); i <= 12; i++) {
          const f = sample(take + (i * 1000) / 30);
          jerk = Math.max(jerk, previous.angleTo(f.eye));
          if (i <= -4) {
            worst = Math.max(worst, f.error);
            twist = Math.max(twist, f.turn);
          }
          if (i >= -18 && i <= -3) descent = Math.max(descent, f.error);
          if (!i) {
            const pocket = glove.localToWorld(new Vector3(0, 0.105, 0.083));
            expect(pocket.distanceTo(new Vector3(...a.pocket)), label).toBeLessThan(0.008);
          }
          previous = f.eye;
        }
        // The leap starts almost straight back. Allow a brief loss
        // of sight during that turn but never on the descent.
        expect(worst, label).toBeLessThan(motion === "jump" ? 0.62 : 0.46);
        expect(descent, label).toBeLessThan(0.27);
        expect(jerk, label).toBeLessThan(motion === "jump" ? 0.22 : 0.43);
        if (contact === "deep") expect(twist, label).toBeGreaterThan(0.7);
        if (key === 20) {
          expect(signaling).toBeGreaterThan(2);
          expect(signaling).toBeLessThan(13);
        }
        expect(sample(start + 900).eye.distanceTo(read.eye), label).toBeLessThan(1e-6);
        actor.dispose();
      }
    } finally {
      factory.dispose();
    }
  },
);
