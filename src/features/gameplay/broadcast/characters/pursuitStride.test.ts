import { SkinnedMesh, Vector3 } from "three";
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
  [20, "flyout", "deep", "p_fix_away_7", 6],
  [212, "triple", "deep", "p_fix_away_7", 6],
  [140, "flyout", "fly", "p_fix_home_3", 2],
  [208, "flyout", "fly", "p_fix_home_8", 4],
  [138, "single", "ground", "p_fix_home_8", 4],
  [49, "flyout", "fly", "p_fix_home_7", 57],
] as const)("holds the loaded cleat on pitch %i", async (pitchKey, kind, contact, id, number) => {
  const play = event(game, { ...game, pitchKey }, { kind, contact });
  play.before.teams = ["ct_fixture_away_00", "ct_fixture_home_00"];
  const [a] = assignments(play);
  Object.assign(a.player, { id, number, handedness: "R" });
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
          point.fromBufferAttribute(position, i).applyMatrix4(shoe.skeleton.boneInverses[index]).y <
            -0.08,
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
    const stop = ms(a.run ? a.catchAt : 0.94);
    let slip = 0;
    for (let t = ms(PITCH_CONTACT); t <= stop; t += 1000 / 30) {
      sample(broadcastProgressAtElapsed(pace, play, t));
      for (const foot of feet) {
        // A passing toe can graze the turf. Require a patch of the
        // tread to stay down before measuring the same studs.
        const down = new Map<number, Vector3>();
        for (const i of foot.studs) {
          shoe.getVertexPosition(i, point).applyMatrix4(shoe.matrixWorld);
          lowestStud = Math.min(lowestStud, point.y);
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
      const gathered = sample(broadcastProgressAtElapsed(pace, play, stop + 1));
      for (const [i, point] of gathered.entries())
        expect(point.distanceTo(take[i])).toBeLessThan(0.005);
    }
    expect(sample(a.catchAt)).toEqual(take);
  } finally {
    factory.dispose();
  }
});
