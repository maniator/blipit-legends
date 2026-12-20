import { Quaternion, SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { PITCH_CONTACT } from "../model/actionClock";
import { assignments } from "../model/coverage";
import { sampleBroadcastPlay } from "../model/movement";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "../model/play";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { BROADCAST_REALISTIC_PACE_MS as pace } from "../pacingConstants";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

// Lakewood/Riverside. The right cleat slid 75 cm on the opening turn
// of the deep chase. Also cover the shorter stop and a lateral high take.
it.each([
  [20, "R", "flyout", "deep", "p_fix_away_7", 6],
  [140, "R", "flyout", "fly", "p_fix_home_3", 2],
  [208, "R", "flyout", "fly", "p_fix_home_8", 4],
  [138, "R", "single", "ground", "p_fix_home_8", 4],
  [49, "R", "flyout", "fly", "p_fix_home_7", 57],
  // From the last running step into the dive and the intentional skid.
  [16, "R", "flyout", "line", "p_fix_home_6", 7],
  [16, "L", "flyout", "line", "p_fix_home_6", 7],
  [112, "R", "flyout", "line", "p_fix_away_7", 56],
  [112, "L", "flyout", "line", "p_fix_away_7", 56],
  [125, "L", "flyout", "line", "p_fix_away_8", 89],
  // Opposite turns off the wall. Track both cleats all the way to release.
  [212, "R", "triple", "deep", "p_fix_away_7", 6],
  [212, "L", "triple", "deep", "p_fix_away_7", 6],
  [108, "R", "double", "line", "p_fix_home_6", 7],
  [108, "L", "double", "line", "p_fix_home_6", 7],
] as const)(
  "holds the loaded cleat on pitch %i (%s)",
  async (pitchKey, handedness, kind, contact, id, number) => {
    const play = event(game, { ...game, pitchKey }, { kind, contact });
    play.before.teams = ["ct_fixture_away_00", "ct_fixture_home_00"];
    if (kind === "flyout" && contact === "line" && pitchKey !== 16)
      play.before.teams = ["LAK", "RIV"];
    const [a] = assignments(play);
    const low = kind === "flyout" && contact === "line";
    if (low) expect(a.motion).toBe(pitchKey === 112 ? "slide" : "dive");
    Object.assign(a.player, { id, number, handedness });
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      const actor = factory.createCharacter({ ...a.player, color: "#234567" });
      const g = actor.group;
      const shoe = g.getObjectByName("Footwear") as SkinnedMesh;
      const { position, skinIndex } = shoe.geometry.attributes;
      const point = new Vector3();
      const feet = ["leftFoot", "rightFoot"].map((name) => {
        const foot = g.getObjectByName(name)!;
        const index = shoe.skeleton.bones.findIndex((b) => b === foot);
        const studs = Array.from({ length: position.count }, (_, i) => i).filter(
          (i) =>
            skinIndex.getX(i) === index &&
            point.fromBufferAttribute(position, i).applyMatrix4(shoe.skeleton.boneInverses[index])
              .y < -0.08,
        );
        return { foot, studs, held: new Map<number, Vector3>(), loads: 0 };
      });
      let lowestHip = Infinity;
      let lowestStud = Infinity;
      let drives = 0;
      let opposed = 0;
      const hips = g.getObjectByName("hips")!;
      const chest = g.getObjectByName("upperChest")!;
      const left = g.getObjectByName("leftHand")!;
      const right = g.getObjectByName("rightHand")!;
      const sample = (p: number) => {
        const frame = sampleBroadcastPlay(play, p);
        const f = frame.players.find((player) => player.id === a.player.id)!;
        g.position.fromArray(f.position);
        g.rotation.y = f.heading;
        actor.setAnimation(f.motion, f.motionProgress, f.hands, f.strideWeight, f.defense);
        g.updateMatrixWorld(true);
        if (f.motion === "run") lowestHip = Math.min(lowestHip, hips.getWorldPosition(point).y);
        // Compare the arms relative to the turning chest while the
        // legs follow the running line. The raised signal owns one arm.
        if (f.motion === "run" && !f.defense?.signal && (f.strideWeight ?? 0) > 0.8) {
          const [l, r] = feet.map(({ foot }) => g.worldToLocal(foot.getWorldPosition(point)).z);
          if (Math.abs(l - r) > 0.35) {
            const swing =
              chest.worldToLocal(left.getWorldPosition(point)).z -
              chest.worldToLocal(right.getWorldPosition(point)).z;
            drives++;
            if (swing * (l - r) < 0) opposed++;
          }
        }
        if (f.hands?.holding)
          expect(
            new Vector3(...actor.ballPosition!()!).distanceTo(new Vector3(...frame.ball)),
          ).toBeLessThan(0.008);
        return feet.map(({ foot }) => foot.getWorldPosition(new Vector3()));
      };
      const ms = (p: number) => broadcastElapsedAtProgress(pace, play, p);
      const take = sample(a.catchAt);
      // During a slide the heel should move with the body once seated.
      const at = ms(a.catchAt);
      const sliding = a.motion === "slide";
      const rear = handedness === "R" ? "right" : "left";
      const thigh = g.getObjectByName(rear + "Thigh")!;
      const shin = g.getObjectByName(rear + "Shin")!;
      const footBone = g.getObjectByName(rear + "Foot")!;
      const last = new Quaternion();
      const stop = low ? at : ms(a.releaseAt ?? (a.run ? a.catchAt : 0.94));
      let slip = 0;
      for (let t = ms(PITCH_CONTACT); t <= stop; t += low ? 1000 / 100 : 1000 / 30) {
        sample(broadcastProgressAtElapsed(pace, play, t));
        if (low) {
          for (const shin of ["leftShin", "rightShin"]) {
            const knee = g.getObjectByName(shin)!.getWorldPosition(point);
            expect(knee.y, shin + " at " + t).toBeGreaterThan(0.07);
          }
        }
        if (sliding) {
          const joint = shin.getWorldPosition(new Vector3());
          const ankle = footBone.getWorldPosition(new Vector3());
          const upper = thigh.getWorldPosition(new Vector3()).sub(joint);
          const lower = ankle.clone().sub(joint);
          const toe = footBone.getWorldDirection(new Vector3());
          if (t > at - 220) {
            // Don't crush the shin against the foot or the calf against
            // the thigh as the trailing cleat comes under the pelvis.
            expect(upper.angleTo(lower)).toBeGreaterThan(0.75);
            expect(toe.angleTo(lower.negate())).toBeGreaterThan(0.53);
            expect(last.angleTo(thigh.quaternion)).toBeLessThan(0.36);
          }
          last.copy(thigh.quaternion);
          if (t > at - 90) continue;
        }
        for (const foot of feet) {
          // A passing toe can graze the turf. Require a patch of the
          // tread to stay down before measuring the same studs.
          const down = new Map<number, Vector3>();
          for (const i of foot.studs) {
            shoe.getVertexPosition(i, point).applyMatrix4(shoe.matrixWorld);
            lowestStud = Math.min(lowestStud, point.y);
            // The rear toe used to brush back down and skid after takeoff.
            if (a.motion === "dive" && t > at - 340 && t < at - 215)
              expect(point.y).toBeGreaterThan(0.004);
            if (point.y <= 0.003) down.set(i, point.clone());
          }
          if (down.size < 8) down.clear();
          else foot.loads++;
          for (const [i, here] of down) {
            const start = foot.held.get(i);
            if (start) {
              slip = Math.max(slip, Math.hypot(start.x - here.x, start.z - here.z));
              down.set(i, start);
            }
          }
          foot.held = down;
        }
      }
      for (const foot of feet) expect(foot.loads).toBeGreaterThan(12);
      expect(opposed / drives).toBeGreaterThan(0.9);
      expect(lowestHip).toBeGreaterThan(0.78);
      expect(lowestStud).toBeGreaterThan(-0.005);
      expect(slip).toBeLessThan(0.025);
      if (a.run) {
        const gathered = sample(broadcastProgressAtElapsed(pace, play, ms(a.catchAt) + 1));
        for (const [i, point] of gathered.entries())
          expect(point.distanceTo(take[i])).toBeLessThan(0.005);
      }
      if (a.run?.carom && a.releaseAt) {
        const lead = handedness === "R" ? 0 : 1;
        const duration = a.releaseAt - a.catchAt;
        const turn = (t: number) => sample(a.catchAt + t * duration);
        // Open onto the glove side, load the back leg, then stride.
        const brace = turn(0.35);
        for (const [ankles, raised] of [
          [turn(0.12), lead],
          [brace, 1 - lead],
          [turn(0.66), lead],
        ] as const) {
          const anchor = ankles[1 - raised];
          expect(anchor.y).toBeLessThan(0.105);
          expect(ankles[raised].y - anchor.y).toBeGreaterThan(0.075);
          expect(ankles[raised].distanceTo(anchor)).toBeGreaterThan(0.2);
        }
        expect(turn(0.35)).toEqual(brace);
      }
      expect(sample(a.catchAt)).toEqual(take);
    } finally {
      factory.dispose();
    }
  },
);
