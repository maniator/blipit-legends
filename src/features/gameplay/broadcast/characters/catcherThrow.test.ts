import { type Object3D, type SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ATTEMPT, attemptPhase, attemptTime } from "../model/actionClock";
import { BASES, BOX_DIRT } from "../model/field";
import { sampleBroadcastPlay } from "../model/movement";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["R", "L"] as const)(
  "steps to the bag and keeps the throw in the %s catcher's hand through release",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    for (const id of ["backstop", "a2", "actor-126", "short"]) {
      const actor = factory.createCharacter({
        id,
        name: "Catcher",
        number: 8,
        handedness,
        role: "catcher",
        color: "#742254",
      });
      const lead = handedness === "R" ? "left" : "right";
      const joint = (name: string) =>
        actor.group.getObjectByName(name)!.getWorldPosition(new Vector3());
      try {
        for (const targetBase of [2, 3] as const) {
          const before: typeof game = {
            ...game,
            baseLayout: targetBase === 2 ? [1, 0, 0] : [0, 1, 0],
            baseRunnerIds: targetBase === 2 ? ["test", null, null] : [null, "test", null],
          };
          const play = event(before, before, { kind: "steal", targetBase });
          play.before.players.find((p) => p.role === "catcher")!.handedness = handedness;
          const sample = (p: number) => {
            const frame = sampleBroadcastPlay(play, p);
            const pose = frame.players.find((p) => p.role === "catcher")!;
            actor.group.position.fromArray(pose.position);
            actor.group.rotation.y = pose.heading;
            actor.setAnimation(pose.motion, pose.motionProgress, pose.hands);
            actor.group.updateMatrixWorld(true);
            return {
              pose,
              foot: joint(lead + "Foot"),
              head: joint("head"),
              hip: joint("hips"),
              ball: new Vector3(...frame.ball),
            };
          };
          const start = sample(ATTEMPT.receive);
          const release = sample(ATTEMPT.throw);
          expect(release.head.y - start.head.y).toBeGreaterThan(0.25);
          const stride = release.foot.clone().sub(start.hip).setY(0);
          const lane = new Vector3(...BASES[targetBase]).sub(start.hip).setY(0);
          expect(stride.angleTo(lane)).toBeLessThan(0.27);
          expect(stride.length()).toBeGreaterThan(0.65);
          let error = 0,
            when = 0;
          for (let n = 420; n <= 700; n += 2) {
            const p = n / 1000;
            const { pose, foot, ball } = sample(p);
            if (p <= ATTEMPT.throw) {
              expect(pose.hands?.holding).toBe(p <= ATTEMPT.transfer ? "glove" : "throwing");
              const miss = new Vector3(...actor.ballPosition!()!).distanceTo(ball);
              if (miss > error) {
                when = p;
                error = miss;
              }
            } else expect(pose.hands?.holding).toBeUndefined();
            if (p >= 0.584) expect(foot.distanceTo(release.foot), p + " foot").toBeLessThan(0.016);
          }
          expect(error, "base " + targetBase + " at " + when).toBeLessThan(0.008);
          expect(sample(ATTEMPT.throw).ball).toEqual(release.ball);
        }
      } finally {
        actor.dispose();
      }
    }
    factory.dispose();
  },
);

// Follow the lowest actual stud on each shoe, including the turn to third.
// An ankle can be above the plate dirt while the entire toe cuts through it.
function cleats(group: Object3D, lead: string) {
  const mesh = group.getObjectByName("Footwear") as SkinnedMesh;
  const { skinIndex } = mesh.geometry.attributes;
  const sides = Array.from({ length: skinIndex.count }, (_, i) =>
    mesh.skeleton.bones[skinIndex.getX(i)].name.startsWith(lead) ? 0 : 1,
  );
  const point = new Vector3();
  return () => {
    const floor = [Infinity, Infinity];
    for (const [i, side] of sides.entries()) {
      mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld);
      floor[side] = Math.min(floor[side], point.y - BOX_DIRT);
    }
    return floor;
  };
}

it.each(["R", "L"] as const)(
  "plants the %s catcher's replacement, stride and return on the plate dirt",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    // Short/narrow and tall/narrow builds formerly missed either the
    // exchange or the release when rising to the same unscaled marks.
    for (const id of ["rigx23258", "rigx1867"]) {
      const actor = factory.createCharacter({
        role: "catcher",
        id,
        handedness,
        name: "Catcher",
        number: 8,
        color: "#742254",
      });
      const { group } = actor,
        lead = handedness === "R" ? "left" : "right";
      const soles = cleats(group, lead);
      const point = (name: string) => group.getObjectByName(name)!.getWorldPosition(new Vector3());
      try {
        for (const targetBase of [2, 3] as const) {
          const before: typeof game = {
            ...game,
            baseLayout: targetBase === 2 ? [1, 0, 0] : [0, 1, 0],
            baseRunnerIds: targetBase === 2 ? ["test", null, null] : [null, "test", null],
          };
          const play = event(before, before, { kind: "steal", targetBase });
          play.before.players.find((p) => p.role === "catcher")!.handedness = handedness;
          const poseAt = (p: number) => {
            const frame = sampleBroadcastPlay(play, p);
            const pose = frame.players.find((player) => player.role === "catcher")!;
            group.position.fromArray(pose.position);
            group.rotation.y = pose.heading;
            actor.setAnimation(pose.motion, pose.motionProgress, pose.hands);
            group.updateMatrixWorld(true);
            if (pose.hands?.holding)
              expect(
                new Vector3(...actor.ballPosition!()!).distanceTo(new Vector3(...frame.ball)),
              ).toBeLessThan(0.002);
            return point(lead + "Foot");
          };
          const planted = poseAt(ATTEMPT.throw);
          poseAt(ATTEMPT.transfer);
          const grip = group
            .getObjectByName("throwingPalm")!
            .localToWorld(new Vector3(0, 0.099, 0.055));
          const web = group
            .getObjectByName("fieldingGlove")!
            .localToWorld(new Vector3(0, 0.105, 0.083));
          expect(grip.distanceTo(web)).toBeLessThan(0.002);
          // The grip must drive through the release without parking or
          // reversing when the clock switches to the flight interval.
          const releaseMs = attemptTime(play.kind, ATTEMPT.throw);
          const palm = (ms: number) => {
            poseAt(attemptPhase(play.kind, releaseMs + ms));
            return group
              .getObjectByName("throwingPalm")!
              .localToWorld(new Vector3(0, 0.099, 0.055));
          };
          const center = palm(0);
          const drive = center.clone().sub(palm(-1));
          const through = palm(1).sub(center);
          expect(drive.length()).toBeGreaterThan(0.007);
          expect(through.distanceTo(drive)).toBeLessThan(0.00035);
          const stance = poseAt(ATTEMPT.receive);
          const trail = (handedness === "R" ? "right" : "left") + "Foot";
          const pivoter = point(trail);
          const elbow = (handedness === "R" ? "right" : "left") + "Forearm";
          let previous = point(elbow);
          let replace = 0,
            stride = 0,
            follow = 0;
          for (let ms = 2430; ms <= 4750; ms += 12) {
            const p = attemptPhase(play.kind, ms);
            const foot = poseAt(p);
            // The former IK pole could flip across the shoulder in a frame,
            // even though the wrist still hit both handoff markers.
            const current = point(elbow);
            expect(current.distanceTo(previous), id + " elbow at " + ms).toBeLessThan(0.15);
            previous = current;
            const [front, rear] = soles();
            expect(Math.abs(Math.min(front, rear)), id + " support at " + ms).toBeLessThan(0.002);
            if (p <= ATTEMPT.transfer) {
              replace = Math.max(replace, rear);
              expect(foot.distanceTo(stance)).toBeLessThan(0.001);
            } else if (p < 0.583) stride = Math.max(stride, front);
            else if (p <= 0.759) {
              follow = Math.max(follow, rear);
              expect(foot.distanceTo(planted)).toBeLessThan(0.001);
            }
          }
          expect(replace).toBeGreaterThan(0.05);
          expect(stride).toBeGreaterThan(0.09);
          expect(follow).toBeGreaterThan(0.08);
          expect(point(lead + "Foot").distanceTo(stance)).toBeLessThan(0.001);
          expect(point(trail).distanceTo(pivoter)).toBeLessThan(0.001);
          // Catch the old one-frame IK jump as the pop enters or leaves the squat.
          const joints = () =>
            ["head", "leftShin", "rightShin", "leftFoot", "rightFoot"].map(point);
          for (const join of [0.451, 0.947]) {
            poseAt(join - 1e-7);
            const last = joints();
            poseAt(join + 1e-7);
            joints().forEach((joint, index) =>
              expect(joint.distanceTo(last[index])).toBeLessThan(0.0001),
            );
          }
        }
      } finally {
        actor.dispose();
      }
    }
    factory.dispose();
  },
);
