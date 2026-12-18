import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { assignments } from "../model/coverage";
import { distanceXZ } from "../model/field";
import { sampleBroadcastPlay } from "../model/movement";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "../model/play";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

// Reproduce the spray, defensive alignment and builds at pitches 11
// and 16 of the Lakewood/Riverside playback. Measure at 120 Hz so a
// smooth-looking broadcast frame cannot hide a discontinuity at contact.
it.each([11, 16])(
  "keeps the catch and weight transfer continuous at pitch %i",
  async (pitchKey) => {
    const ground = pitchKey === 11;
    const play = event(
      game,
      { ...game, pitchKey },
      ground
        ? { kind: "groundout", forceBase: 1, contact: "ground", pitchType: "slider" }
        : { kind: "flyout", contact: "line", pitchType: "curveball" },
    );
    play.before.teams = ["ct_fixture_away_00", "ct_fixture_home_00"];
    const id = ground ? "p_fix_home_5" : "p_fix_home_6";
    const player = play.before.players.find((p) => p.slot === (ground ? "SS" : "LF"))!;
    player.handedness = "R";
    player.number = ground ? 15 : 7;
    player.id = id;
    const [assignment] = assignments(play);
    expect(assignment.player.slot).toBe(ground ? "SS" : "LF");
    expect(assignment.motion).toBe(ground ? "field" : "dive");
    const ms = (p: number) => broadcastElapsedAtProgress(6500, play, p);
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const actor = factory.createCharacter({
      role: "fielder",
      id,
      name: "Fielder",
      number: ground ? 15 : 7,
      handedness: "R",
      color: "#6f343e",
    });
    const joint = (name: string) =>
      actor.group.getObjectByName(name)!.getWorldPosition(new Vector3());
    function sample(p: number) {
      const frame = sampleBroadcastPlay(play, p);
      const fielder = frame.players.find((a) => a.id === assignment.player.id)!;
      actor.group.position.fromArray(fielder.position);
      actor.group.rotation.y = fielder.heading;
      actor.setAnimation(
        fielder.motion,
        fielder.motionProgress,
        fielder.hands,
        fielder.strideWeight,
        fielder.defense,
      );
      const ball = new Vector3(...frame.ball);
      if (fielder.hands?.holding) {
        const socket = new Vector3(...actor.ballPosition!()!);
        expect(socket.distanceTo(ball), "held " + p).toBeLessThan(0.008);
      }
      const glove = actor.group
        .getObjectByName("fieldingGlove")!
        .localToWorld(new Vector3(0, 0.105, 0.083));
      return {
        head: joint("head"),
        hip: joint("hips"),
        foot: joint("leftFoot"),
        glove,
        ball,
        fielder,
      };
    }
    try {
      const take = assignment.catchAt;
      const phase = (frame: number) =>
        broadcastProgressAtElapsed(6500, play, ms(take) + (1000 * frame) / 120);
      const frames = Array.from({ length: ground ? 69 : 100 }, (_, i) =>
        sample(phase(ground ? i - 12 : i - 90)),
      );
      const at = (frame: number) => frames[frame + (ground ? 12 : 90)];
      const peak = (part: "head" | "hip" | "foot" | "glove") =>
        Math.max(...frames.slice(1).map((f, i) => f[part].distanceTo(frames[i][part])));
      // Last five open frames approach continuously. A sudden magnetic
      // pull would increase the closing speed just before possession.
      const gap = (frame: number) => at(frame).glove.distanceTo(at(frame).ball);
      for (let i = -5; i < 0; i++) {
        const closing = (gap(i) - gap(i + 1)) * 120;
        expect(closing).toBeGreaterThan(ground ? 7 : 28);
        expect(closing).toBeLessThan(ground ? 12 : 35);
      }
      expect(peak("head")).toBeLessThan(ground ? 0.047 : 0.102);
      expect(peak("hip")).toBeLessThan(ground ? 0.035 : 0.088);
      expect(peak("foot")).toBeLessThan(ground ? 0.08 : 0.14);
      expect(peak("glove")).toBeLessThan(ground ? 0.071 : 0.128);
      const captured = sample(take);
      expect(captured.fielder.hands?.holding).toBe("glove");
      if (ground) {
        // The free hand covers the pocket while the torso leans into
        // the scoop. Keep the forearm outside the jersey throughout the
        // transfer, then let the elbow lead the hand away from the chest.
        for (let frame = -36; frame <= 35; frame++) {
          const { glove } = sample(phase(frame));
          const elbow = joint("rightForearm");
          const hand = joint("rightHand");
          const local = (point: Vector3) => actor.group.worldToLocal(point.clone());
          if (frame <= 22) {
            const shoulder = local(joint("rightUpperArm"));
            expect(local(hand).z - shoulder.z, String(frame)).toBeGreaterThan(0.08);
          }
          for (const torso of ["spine", "chest", "upperChest"]) {
            const center = joint(torso);
            for (const t of [0, 0.25, 0.5, 0.75, 1]) {
              const point = elbow.clone().lerp(hand, t);
              expect(point.distanceTo(center), torso + " " + frame).toBeGreaterThan(0.185);
            }
          }
          if (frame === 0) {
            expect(hand.y - glove.y).toBeGreaterThan(0.12);
            expect(hand.distanceTo(glove)).toBeLessThan(0.36);
          }
          if (frame === 20) expect(joint("rightFinger3_2").distanceTo(glove)).toBeLessThan(0.08);
          if (frame === 35) {
            expect(local(elbow).x).toBeLessThan(-0.29);
            expect(hand.distanceTo(glove)).toBeGreaterThan(0.46);
          }
        }
        const release = sample(assignment.releaseAt!);
        // At 133 ms the outstretched hand and head should still be low.
        expect(at(16).head.y).toBeLessThan(1.16);
        expect(at(16).fielder.hands?.holding).toBe("glove");
        expect(at(25).fielder.hands?.holding).toBe("throwing");
        expect(release.foot.distanceTo(at(49).foot)).toBeLessThan(0.008);
        expect(distanceXZ(release.fielder.position, captured.fielder.position)).toBeGreaterThan(
          0.54,
        );
        expect(release.ball.y).toBeLessThan(1.35);
      } else {
        expect(at(-65).fielder.motion).toBe("dive");
        expect(at(-42).head.y).toBeLessThan(1.36);
        expect(at(-20).head.y).toBeLessThan(0.85);
        expect(at(-1).fielder.hands?.holding).toBeUndefined();
        expect(captured.glove.distanceTo(captured.ball)).toBeLessThan(0.008);
      }
      expect(sample(take)).toEqual(captured);
    } finally {
      actor.dispose();
      factory.dispose();
    }
  },
);
