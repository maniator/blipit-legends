import { type Object3D, Quaternion, type SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { GATHER_SHARE, PITCH_CONTACT } from "../model/actionClock";
import { assignments } from "../model/coverage";
import { stance } from "../model/defensiveStance";
import { sampleBroadcastPlay } from "../model/movement";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "../model/play";
import { pursuit, readAt } from "../model/pursuit";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { BROADCAST_REALISTIC_PACE_MS } from "../pacingConstants";
import { soleHeight } from "./gait";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

// The player scales differ along each axis. Compose joint rotations
// directly so matrix shear cannot register as a turn of the wrist.
function orientation(node: Object3D) {
  const q = node.quaternion.clone();
  for (let parent = node.parent; parent; parent = parent.parent) q.premultiply(parent.quaternion);
  return q.normalize();
}

// Reproduce the two-metre retreat, both feeds to second, the change
// from a shuffle to a run (#230/#131), and a turn from each side.
it.each([
  [209, "groundout", "2B", "p_fix_away_3", 80, "R"],
  [13, "fielder-choice", "2B", "p_fix_away_3", 27, "R"],
  [104, "double-play", "2B", "p_fix_away_3", 27, "R"],
  [114, "groundout", "2B", "p_fix_away_3", 27, "R"],
  [230, "groundout", "2B", "p_fix_away_3", 80, "R"],
  [131, "groundout", "2B", "p_fix_home_3", 33, "R"],
  [66, "groundout", "3B", "p_fix_away_4", 13, "L"],
  [157, "groundout", "SS", "p_fix_home_5", 19, "R"],
] as const)(
  "plants the cleats from the first step through recovery from the primary throw on #%i",
  async (pitchKey, kind, slot, id, number, handedness) => {
    const forceBase = kind === "groundout" ? 1 : 2;
    const play = event(game, { ...game, pitchKey }, { kind, forceBase, contact: "ground" });
    play.before.teams =
      forceBase === 1 && pitchKey !== 114
        ? ["LAK", "RIV"]
        : ["ct_fixture_away_00", "ct_fixture_home_00"];
    const [{ player, catchAt, releaseAt }] = assignments(play);
    expect(player.slot).toBe(slot);
    Object.assign(player, { id, number, handedness });
    const { plant, facing, sidearm } = stance(assignments(play)[0]);
    const path = { player, destination: plant, facing, arrive: catchAt, p: PITCH_CONTACT };
    const pace = BROADCAST_REALISTIC_PACE_MS;
    const time = (p: number) => broadcastElapsedAtProgress(pace, play, p);
    const read = time(readAt(play, path));
    const take = time(catchAt);
    const transfer = time(catchAt + GATHER_SHARE * (releaseAt! - catchAt));
    const release = time(releaseAt!);
    const reset = time(releaseAt! + (sidearm ? 0.035 : 0.1));
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const actor = factory.createCharacter(player);
    const group = actor.group;
    const glove = group.getObjectByName("fieldingGlove")!;
    const pants = group.getObjectByName("Uniform") as SkinnedMesh;
    const leg = pants.geometry.attributes.skinIndex;
    const cloth = Array.from({ length: leg.count }, (_, i) => i).filter((i) =>
      /Thigh|Shin/.test(pants.skeleton.bones[leg.getX(i)].name),
    );
    expect(cloth.length).toBeGreaterThan(0);
    const shoe = group.getObjectByName("Footwear") as SkinnedMesh;
    const { position, skinIndex } = shoe.geometry.attributes;
    const point = new Vector3();
    function legGap(socket: Vector3) {
      const pocket = glove.localToWorld(socket);
      let gap = Infinity;
      for (const i of cloth) {
        pants.getVertexPosition(i, point).applyMatrix4(pants.matrixWorld);
        gap = Math.min(gap, point.distanceTo(pocket));
      }
      return gap;
    }
    const tread = ["leftFoot", "rightFoot"].map((name) => {
      const index = shoe.skeleton.bones.findIndex((b) => b.name === name);
      const studs = Array.from({ length: position.count }, (_, i) => i).filter(
        (i) =>
          skinIndex.getX(i) === index &&
          point.fromBufferAttribute(position, i).applyMatrix4(shoe.skeleton.boneInverses[index]).y <
            -0.08,
      );
      return { studs, held: new Map<number, Vector3>(), loads: 0 };
    });
    function sample(ms: number) {
      const p = broadcastProgressAtElapsed(pace, play, ms);
      const frame = sampleBroadcastPlay(play, p);
      const f = frame.players.find((a) => a.id === id)!;
      group.position.fromArray(f.position);
      group.rotation.y = f.heading;
      actor.setAnimation(f.motion, f.motionProgress, f.hands, f.strideWeight, f.defense);
      if (ms <= take) {
        expect(f.position).toEqual(pursuit(play, { ...path, p }).position);
        if (pitchKey === 209) expect(Math.cos(f.heading - player.heading)).toBeGreaterThan(0.95);
      }
      if (f.hands?.holding)
        expect(
          new Vector3(...actor.ballPosition!()!).distanceTo(new Vector3(...frame.ball)),
        ).toBeLessThan(0.008);
      const feet = ["leftFoot", "rightFoot"].map((name) => {
        const bone = group.getObjectByName(name)!;
        const point = bone.getWorldPosition(new Vector3());
        const e = bone.matrixWorld.elements;
        point.y -= soleHeight(e[5], -e[9], e[1]);
        return point;
      });
      return { feet, hip: group.getObjectByName("hips")!.getWorldPosition(new Vector3()) };
    }
    try {
      // The empty mitt hangs beside the thigh as the fielder sets.
      // Track the leather itself through the handoff into the first step.
      function readGlove(ms: number) {
        sample(ms);
        group.updateMatrixWorld(true);
        expect(legGap(new Vector3(0, 0.105, 0.024))).toBeGreaterThan(0.11);
        return glove.getWorldPosition(new Vector3());
      }
      for (const p of [0.2, 0.25, 0.3]) readGlove(time(p));
      const before = readGlove(time(PITCH_CONTACT) - 0.1);
      expect(readGlove(time(PITCH_CONTACT)).distanceTo(before)).toBeLessThan(0.01);
      expect(readGlove(read).distanceTo(before)).toBeLessThan(0.01);
      const ready = sample(time(PITCH_CONTACT)).feet;
      expect(sample(read).feet).toEqual(ready);
      let previous = sample(read),
        air = 0,
        slip = 0;
      let returnLift = 0;
      let lastWeb = orientation(glove);
      for (let ms = read; ms <= reset + 10; ms += 10) {
        const { feet, hip } = sample(ms);
        // A shortest-path reversal in the last stride can flip the
        // web by sixty degrees even with a perfect pickup socket.
        if (ms <= take) {
          const web = orientation(glove);
          expect(web.angleTo(lastWeb)).toBeLessThan(0.44);
          lastWeb = web;
        }
        if (ms > release) returnLift = Math.max(returnLift, feet[handedness === "R" ? 0 : 1].y);
        expect(Math.abs(hip.y - previous.hip.y)).toBeLessThan(0.04);
        expect(feet[0].distanceTo(feet[1])).toBeGreaterThan(0.14);
        air = Math.min(feet[0].y, feet[1].y) < 0.012 ? 0 : air + 10;
        expect(air).toBeLessThanOrEqual(slot === "2B" ? 0 : 90);
        group.updateMatrixWorld(true);
        if (ms >= time(catchAt - 0.06) && ms <= transfer) {
          // The leather extends about 12 cm either side of the socket.
          // Check the trouser surface as the knees bend, not just the joints.
          expect(legGap(new Vector3(0, 0.105, 0.083))).toBeGreaterThan(0.14);
        }
        // Track the same loaded studs. A foot rotating on the spot can
        // drag its heel even though the ankle itself barely moves.
        for (const foot of tread) {
          const down = new Map<number, Vector3>();
          for (const i of foot.studs) {
            shoe.getVertexPosition(i, point).applyMatrix4(shoe.matrixWorld);
            if (point.y <= 0.003) down.set(i, point.clone());
          }
          if (down.size < 8) down.clear();
          else if (ms >= transfer && ms <= release) foot.loads++;
          for (const [i, here] of down) {
            const start = foot.held.get(i);
            if (!start) continue;
            slip = Math.max(slip, Math.hypot(start.x - here.x, start.z - here.z));
            down.set(i, start);
          }
          foot.held = down;
        }
        const travel = (ms - read) / (take - read);
        if ([209, 13, 104].includes(pitchKey) && travel > 0.25 && travel < 0.65) {
          const pocket = glove.localToWorld(new Vector3(0, 0.105, 0.083));
          expect(group.worldToLocal(pocket).z).toBeGreaterThan(0.4);
          expect(hip.y).toBeLessThan(0.76);
          expect(Math.max(feet[0].y, feet[1].y)).toBeLessThan(0.08);
        }
        previous = { feet, hip };
      }
      for (const foot of tread) expect(foot.loads).toBeGreaterThan(4);
      expect(slip).toBeLessThan(0.015);
      expect(returnLift).toBeGreaterThan(0.045);
      // The two sides of each handoff must also agree on the thigh's
      // rotation around its axis, even when the foot is motionless.
      function legs(ms: number) {
        sample(ms);
        return ["leftThigh", "rightThigh", "leftShin", "rightShin"].map((name) =>
          orientation(group.getObjectByName(name)!),
        );
      }
      for (const time of [take, transfer, release, reset]) {
        const before = legs(time - 0.1);
        legs(time + 0.1).forEach((q, i) => expect(q.angleTo(before[i])).toBeLessThan(0.02));
      }
      const catchFeet = sample(take).feet;
      for (const [i, side] of ["left", "right"].entries()) {
        const shoe = group.getObjectByName(side + "Foot")!;
        const toe = new Vector3().setFromMatrixColumn(shoe.matrixWorld, 2).setY(0);
        const knee = group.getObjectByName(side + "Shin")!.getWorldPosition(new Vector3());
        expect(knee.sub(catchFeet[i]).setY(0).angleTo(toe)).toBeLessThan(0.08);
      }
      const support = sample(transfer).feet.map((foot, i) => foot.distanceTo(catchFeet[i]));
      expect(Math.min(...support)).toBeLessThan(0.005);
      expect(Math.max(...support)).toBeGreaterThan(0.06);
      expect(sample(read).feet).toEqual(ready);
    } finally {
      actor.dispose();
      factory.dispose();
    }
  },
);
