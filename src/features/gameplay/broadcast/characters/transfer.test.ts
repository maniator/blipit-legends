import { Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { assignments } from "../model/coverage";
import { sampleBroadcastPlay } from "../model/movement";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "../model/play";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

// The second baseman previously pulled his hand through his face at
// the exchange. Replay that cut alongside a low throw, a comebacker,
// the double-play feed and a center fielder's return from the wall.
const plays = [
  [11, "SS", "p_fix_away_5", { kind: "groundout", forceBase: 1, contact: "ground" }],
  [13, "2B", "p_fix_away_3", { kind: "fielder-choice", forceBase: 2, contact: "ground" }],
  [24, "P", "p_fix_away_p1", { kind: "groundout", forceBase: 1, contact: "ground" }],
  [104, "2B", "p_fix_away_3", { kind: "double-play", forceBase: 2, contact: "ground" }],
  [104, "SS", "p_fix_away_5", { kind: "double-play", forceBase: 2, contact: "ground" }],
  [212, "CF", "p_fix_away_7", { kind: "triple", contact: "deep" }],
] as const;

it.each(plays)(
  "keeps the transfer clear and accelerates through release on pitch %i at %s",
  async (key, slot, id, result) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      for (const handedness of ["R", "L"] as const) {
        const play = event(
          game,
          { ...game, pitchKey: key },
          { ...result, pitchType: key === 104 ? "changeup" : "fastball" },
        );
        play.before.teams = ["ct_fixture_away_00", "ct_fixture_home_00"];
        const player = play.before.players.find((p) => p.slot === slot)!;
        player.id = id;
        player.handedness = handedness;
        const relay = key === 104 && slot === "SS";
        const a = assignments(play)[relay ? 1 : 0];
        expect(a.player.id).toBe(id);
        const actor = factory.createCharacter({ ...player, color: "#6f343e" });
        const group = actor.group;
        const side = handedness === "R" ? "right" : "left";
        const joint = (name: string) =>
          group.getObjectByName(name)!.getWorldPosition(new Vector3());
        const sample = (p: number) => {
          const frame = sampleBroadcastPlay(play, p);
          const pose = frame.players.find((f) => f.id === id)!;
          group.position.fromArray(pose.position);
          group.rotation.y = pose.heading;
          actor.setAnimation(
            pose.motion,
            pose.motionProgress,
            pose.hands,
            pose.strideWeight,
            pose.defense,
          );
          const head = joint("head"),
            wrist = joint(side + "Hand"),
            elbow = joint(side + "Forearm");
          const ball = new Vector3(...frame.ball);
          return {
            wrist,
            hand: pose.hands?.throwing,
            ball,
            head,
            elbow,
            angle: joint(side + "UpperArm")
              .sub(elbow)
              .angleTo(wrist.clone().sub(elbow)),
            upward: group.getObjectByName("neck")!.getWorldDirection(new Vector3()).y,
            palm: group.getObjectByName("throwingPalm")!.getWorldDirection(new Vector3()).y,
            socket: actor.ballPosition?.(),
          };
        };
        const release = a.releaseAt!;
        const span = release - a.catchAt;
        const start = sample(a.catchAt);
        for (let i = 0; i <= 48; i++) {
          const pose = sample(a.catchAt + (span * i) / 48);
          const where = [slot, handedness, i].join(" ");
          expect(pose.wrist.distanceTo(pose.head), where).toBeGreaterThan(0.18);
          expect(pose.ball.distanceTo(pose.head), where).toBeGreaterThan(0.2);
          expect(pose.upward, where).toBeLessThan(0.25);
          // Pull the ball out and around the shoulder. A straight path
          // across it pinched the relay elbow down to 29 degrees.
          if (i >= 19 && i <= 40) expect(pose.angle, where).toBeGreaterThan(0.93);
          if (i >= 31 && i <= 39) expect(pose.palm, where).toBeGreaterThan(-0.58);
          expect(pose.socket, where).toBeDefined();
          expect(new Vector3(...pose.socket!).distanceTo(pose.ball), where).toBeLessThan(0.008);
        }
        const at = sample(release);
        const clock = broadcastElapsedAtProgress(6500, play, release);
        const ms = (offset: number) =>
          sample(broadcastProgressAtElapsed(6500, play, clock + offset));
        // Follow the wrist through the release marker at game speed. A
        // smoothstep ending here would stop it while the ball flies away.
        // The pivot used to go from a 6 m/s grip to a 33 m/s ball.
        // Check both sides in wall time, including clock slope changes
        // on the force and the lower arc of a short underhand feed.
        const before = ms(-0.1);
        const after = ms(0.1);
        const held = at.ball.clone().sub(before.ball);
        const flight = after.ball.clone().sub(at.ball);
        const follow = new Vector3(...after.hand!).sub(at.ball);
        expect(new Vector3(...before.socket!).distanceTo(before.ball)).toBeLessThan(0.008);
        for (const hand of [held, follow]) {
          expect(hand.angleTo(flight)).toBeLessThan(0.01);
          expect(hand.length() / flight.length()).toBeGreaterThan(0.94);
          expect(hand.length() / flight.length()).toBeLessThan(1.02);
        }
        // Keep the acceleration visible at ordinary frame rates too.
        const approach = at.ball.clone().sub(ms(-16).ball);
        expect(approach.angleTo(flight)).toBeLessThan(0.25);
        expect(approach.length()).toBeGreaterThan(held.length() * 48);
        expect(at.angle).toBeGreaterThan(relay ? 1.6 : 1.9);
        expect(at.wrist.distanceTo(ms(-10).wrist)).toBeGreaterThan(0.03);
        expect(ms(80).wrist.distanceTo(ms(80).head)).toBeGreaterThan(0.24);
        expect(ms(80).socket).toBeUndefined();
        expect(sample(a.catchAt)).toEqual(start);
        actor.dispose();
      }
    } finally {
      factory.dispose();
    }
  },
);
