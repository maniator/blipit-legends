import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { Scene, type SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  broadcastElapsedAtProgress,
  type BroadcastPlay,
  broadcastProgressAtElapsed,
  createBroadcastSnapshot,
  PITCH_CONTACT,
  RELEASE,
  RETURN_CATCH,
  sampleBroadcastPlay,
} from "../model";
import { MOUND, moundHeight } from "../model/field";
import { ActorPool } from "../renderer/actorPool";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

async function plate(handedness: "L" | "R", id: string) {
  const state = createFreshGameState(["away", "home"]);
  const before = createBroadcastSnapshot(state);
  // The visual pitch lane depends on the otherwise random game instance ID.
  before.gameId = "game_receive929";
  const players = before.players.filter((p) => p.role === "pitcher" || p.role === "catcher");
  for (const p of players) {
    p.handedness = handedness;
    p.id = id + "-" + p.role;
  }
  before.players = players;
  const play: BroadcastPlay = {
    before,
    after: before,
    kind: "called-strike",
    contact: "fly",
    pitchType: "fastball",
    swung: false,
    intentionalWalk: false,
    walkOff: false,
    halfChanged: false,
    eventKey: "test",
  };
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const scene = new Scene();
  const factory = await loadCharacterFactory();
  const pool = new ActorPool(scene, factory);
  function sample(p: number, idle = 0) {
    const frame = sampleBroadcastPlay(play, p);
    pool.update(frame, idle);
    const [pitcher, catcher] = scene.children;
    const side = handedness === "L" ? "left" : "right";
    const hand = (actor: typeof pitcher) =>
      actor.getObjectByName(side + "Finger3_1")!.getWorldPosition(new Vector3());
    const mitt = (actor: typeof pitcher) =>
      actor.getObjectByName("fieldingGlove")!.localToWorld(new Vector3(0, 0.105, 0.083));
    const wristFlexion = (actor: typeof pitcher) => {
      const wrist = actor.getObjectByName(side + "Hand")!.getWorldPosition(new Vector3());
      const elbow = actor.getObjectByName(side + "Forearm")!.getWorldPosition(new Vector3());
      return hand(actor).sub(wrist).angleTo(wrist.sub(elbow));
    };
    return {
      ball: new Vector3(...frame.ball),
      palm: pitcher.getObjectByName("throwingPalm")!.localToWorld(new Vector3(0, 0.099, 0.055)),
      leadFoot: pitcher
        .getObjectByName((side === "left" ? "right" : "left") + "Foot")!
        .getWorldPosition(new Vector3()),
      backFoot: pitcher.getObjectByName(side + "Foot")!.getWorldPosition(new Vector3()),
      flexion: [wristFlexion(pitcher), wristFlexion(catcher)],
      pitcherHand: hand(pitcher),
      catcherHand: hand(catcher),
      catcherMitt: mitt(catcher),
      pitcherMitt: mitt(pitcher),
    };
  }
  return {
    sample,
    play,
    get pitcher() {
      return scene.children[0];
    },
    dispose: () => {
      pool.dispose();
      factory.dispose();
    },
  };
}

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

describe.each(["L", "R"] as const)("%s throwing side on the actual GLB skeleton", (handedness) => {
  it("sweeps the released arm past the jersey and clears the glove during recovery", async () => {
    const fixture = await plate(handedness, "player-42");
    try {
      const side = handedness === "R" ? "right" : "left";
      const point = new Vector3();
      const vertex = new Vector3();
      let clearance = 1;
      for (let i = 20; i <= 50; i++) {
        const frame = fixture.sample(i / 100);
        const pitcher = fixture.pitcher;
        pitcher.updateMatrixWorld(true);
        const elbow = pitcher.getObjectByName(side + "Forearm")!.getWorldPosition(new Vector3());
        const wrist = pitcher.getObjectByName(side + "Hand")!.getWorldPosition(new Vector3());
        const jersey = pitcher.getObjectByName("Uniform") as SkinnedMesh;
        const uv = jersey.geometry.getAttribute("uv");
        for (let j = 0; j < uv.count; j++) {
          // Front and back jersey panels in the uniform atlas, excluding the sleeves.
          if (uv.getX(j) * 512 >= 369 || uv.getY(j) * 512 >= 170) continue;
          jersey.getVertexPosition(j, vertex).applyMatrix4(jersey.matrixWorld);
          for (let k = 0; k <= 6; k++) {
            point.lerpVectors(elbow, wrist, k / 6);
            clearance = Math.min(clearance, vertex.distanceToSquared(point));
          }
        }
        expect(frame.flexion[0]).toBeLessThan(Math.PI / 2);
        expect(frame.pitcherHand.distanceTo(frame.pitcherMitt)).toBeGreaterThan(0.12);
      }
      expect(Math.sqrt(clearance)).toBeGreaterThan(0.052);
    } finally {
      fixture.dispose();
    }
  });
  it("hides the pitch in the mitt until the hands separate", async () => {
    const { sample, dispose } = await plate(handedness, "player-42");
    try {
      for (const p of [0, 0.03, 0.065]) {
        const { pitcherMitt, palm, ball } = sample(p);
        expect(palm.distanceTo(ball)).toBeLessThan(0.008);
        expect(pitcherMitt.distanceTo(ball)).toBeLessThan(0.008);
      }
      expect(sample(0.11).pitcherMitt.distanceTo(sample(0.11).ball)).toBeGreaterThan(0.3);
    } finally {
      dispose();
    }
  });
  it.each(["player-42", "wide-18345"])(
    "carries %s's set in front of the turning chest and leads with the glove without an elbow flip",
    async (id) => {
      const fixture = await plate(handedness, id);
      try {
        const side = handedness === "R" ? "left" : "right";
        const point = (name: string) =>
          fixture.pitcher.getObjectByName(name)!.getWorldPosition(new Vector3());
        for (const stretch of [false, true]) {
          if (stretch)
            fixture.play.before.players.push({
              ...fixture.play.before.players[0],
              id: "lead",
              role: "runner",
              base: 1,
            });
          const sample = (ms: number) =>
            fixture.sample(broadcastProgressAtElapsed(6500, fixture.play, ms));
          const load = sample(440);
          const left = point("leftUpperArm"),
            right = point("rightUpperArm");
          const front = new Vector3(right.z - left.z, 0, left.x - right.x).normalize();
          const center = left.lerp(right, 0.5);
          expect.soft(load.palm.clone().sub(center).dot(front)).toBeGreaterThan(0.18);
          expect(load.pitcherMitt.distanceTo(load.ball)).toBeLessThan(0.008);
          let previous = point(side + "Forearm"),
            jump = 0;
          for (let ms = 445; ms <= 1500; ms += 5) {
            const frame = sample(ms);
            const elbow = point(side + "Forearm");
            jump = Math.max(jump, elbow.distanceTo(previous));
            previous = elbow;
            if (ms === 800)
              expect(frame.pitcherMitt.z).toBeLessThan(point(side + "UpperArm").z - 0.3);
            if (ms <= 1100) expect(frame.palm.distanceTo(frame.ball)).toBeLessThan(0.008);
          }
          expect.soft(jump, stretch ? "stretch" : "windup").toBeLessThan(0.035);
        }
      } finally {
        fixture.dispose();
      }
    },
  );
  it("turns the hips ahead of the shoulder line as the front cleat lands", async () => {
    const fixture = await plate(handedness, "player-42");
    try {
      const point = (name: string) =>
        fixture.pitcher.getObjectByName(name)!.getWorldPosition(new Vector3());
      const yaw = (joint: string) => {
        const span = point("right" + joint).sub(point("left" + joint));
        return Math.atan2(handedness === "L" ? -span.z : span.z, span.x);
      };
      const peak = { hips: 0, shoulders: 0 };
      let pelvis = 0,
        chest = 0,
        fastestHip = 0,
        fastestShoulder = 0;
      for (let ms = 845; ms <= 1100; ms += 5) {
        const frame = fixture.sample(broadcastProgressAtElapsed(6500, fixture.play, ms));
        const hip = yaw("Thigh"),
          shoulder = yaw("UpperArm");
        if (pelvis - hip > fastestHip) {
          fastestHip = pelvis - hip;
          peak.hips = ms;
        }
        if (chest - shoulder > fastestShoulder) {
          fastestShoulder = chest - shoulder;
          peak.shoulders = ms;
        }
        if (ms === 970) {
          // The shoulder and hip spans come from the exported, scaled rig.
          expect.soft(shoulder - hip).toBeGreaterThan(Math.PI / 6);
          expect(shoulder - hip).toBeLessThan(Math.PI / 3);
        }
        expect(frame.palm.distanceTo(frame.ball)).toBeLessThan(0.008);
        pelvis = hip;
        chest = shoulder;
      }
      expect(peak.shoulders - peak.hips).toBeGreaterThanOrEqual(20);
      expect(peak.shoulders - peak.hips).toBeLessThan(100);
    } finally {
      fixture.dispose();
    }
  });
  it("rolls over a planted rear cleat and keeps the stride knee unlocked on the way down", async () => {
    const fixture = await plate(handedness, "actor-126");
    try {
      const trail = handedness === "R" ? "right" : "left";
      const lead = handedness === "R" ? "left" : "right";
      const sample = (ms: number) =>
        fixture.sample(broadcastProgressAtElapsed(6500, fixture.play, ms));
      sample(0);
      const actor = fixture.pitcher;
      const foot = actor.getObjectByName(trail + "Foot")!;
      const sole = actor.getObjectByName("Footwear") as SkinnedMesh;
      const stud = foot.localToWorld(new Vector3(0, -0.075, 0.205));
      // Follow a real vertex through the turn and heel lift. The ankle
      // itself moves forward even on a perfectly planted toe.
      const vertex = (i: number) =>
        sole.getVertexPosition(i, new Vector3()).applyMatrix4(sole.matrixWorld);
      actor.updateMatrixWorld(true);
      let index = 0,
        closest = Infinity;
      for (let i = 0; i < sole.geometry.attributes.position.count; i++) {
        const distance = vertex(i).distanceToSquared(stud);
        if (distance < closest) {
          closest = distance;
          index = i;
        }
      }
      const start = vertex(index);
      let drift = 0,
        flex = Math.PI;
      for (let ms = 5; ms <= 965; ms += 5) {
        const { leadFoot } = sample(ms);
        actor.updateMatrixWorld(true);
        const delta = vertex(index).sub(start);
        drift = Math.max(drift, Math.hypot(delta.x, delta.z));
        if (ms < 790) continue;
        const hip = actor.getObjectByName(lead + "Thigh")!.getWorldPosition(new Vector3());
        const knee = actor.getObjectByName(lead + "Shin")!.getWorldPosition(new Vector3());
        flex = Math.min(flex, knee.clone().sub(hip).angleTo(leadFoot.sub(knee)));
      }
      expect.soft(drift).toBeLessThan(0.012);
      expect(flex).toBeGreaterThan(0.25);
    } finally {
      fixture.dispose();
    }
  });
  it.each(["long", "wide-18345"])(
    "sweeps %s's pivot leg out as the throwing arm follows through below the chest",
    async (id) => {
      const fixture = await plate(handedness, id);
      try {
        const { play, sample } = fixture;
        const release = sample(RELEASE);
        const start = broadcastElapsedAtProgress(6500, play, RELEASE);
        const end = broadcastElapsedAtProgress(6500, play, PITCH_CONTACT);
        const side = handedness === "R" ? "right" : "left";
        const joint = (name: string) =>
          fixture.pitcher.getObjectByName(side + name)!.getWorldPosition(new Vector3());
        const angle = (a: Vector3, b: Vector3, c: Vector3) =>
          (a.clone().sub(b).angleTo(c.clone().sub(b)) * 180) / Math.PI;
        // The ankle is already elevated on the rolled toe. Check the studs.
        fixture.pitcher.updateMatrixWorld(true);
        const shoe = fixture.pitcher.getObjectByName("Footwear") as SkinnedMesh;
        const point = new Vector3();
        let gap = Infinity;
        for (let i = 0; i < shoe.geometry.attributes.position.count; i++) {
          const bone = shoe.skeleton.bones[shoe.geometry.attributes.skinIndex.getX(i)];
          if (!bone.name.startsWith(side)) continue;
          shoe.getVertexPosition(i, point).applyMatrix4(shoe.matrixWorld);
          gap = Math.min(gap, point.y - moundHeight(point.x, point.z));
        }
        expect(release.palm.distanceTo(release.ball)).toBeLessThan(0.008);
        expect.soft(gap).toBeGreaterThan(-0.005);
        expect.soft(gap).toBeLessThan(0.06);
        let previous = angle(joint("Thigh"), joint("Shin"), release.backFoot);
        let turn = 0,
          widest = 0,
          when = 0,
          maxKnee = 0,
          minElbow = 180;
        const extended = new Vector3();
        for (let ms = 10; ms < end - start; ms += 10) {
          const frame = sample(broadcastProgressAtElapsed(6500, play, start + ms));
          const knee = angle(joint("Thigh"), joint("Shin"), frame.backFoot);
          turn = Math.max(turn, Math.abs(knee - previous));
          previous = knee;
          maxKnee = Math.max(maxKnee, knee);
          if (Math.abs(frame.backFoot.x) > widest) {
            widest = Math.abs(frame.backFoot.x);
            when = ms;
          }
          expect(frame.leadFoot.distanceTo(release.leadFoot)).toBeLessThan(0.012);
          const wrist = joint("Hand");
          if (ms === 30) extended.copy(wrist);
          if (ms >= 30 && ms <= 160)
            minElbow = Math.min(minElbow, angle(joint("UpperArm"), joint("Forearm"), wrist));
          if (ms === 110) {
            expect.soft(wrist.z - extended.z).toBeLessThan(0.08);
            expect.soft(extended.y - wrist.y).toBeGreaterThan(0.4);
          }
        }
        expect.soft(minElbow).toBeGreaterThan(100);
        expect.soft(maxKnee).toBeLessThan(155);
        expect.soft(turn).toBeLessThan(8);
        expect.soft(widest).toBeGreaterThan(0.58);
        expect(when).toBeGreaterThan(260);
      } finally {
        fixture.dispose();
      }
    },
  );
  it("plants the stride foot through release and shortens the leg kick from the stretch", async () => {
    const { sample, play, dispose } = await plate(handedness, "player-42");
    try {
      const full = sample(0.09).leadFoot;
      for (const occupied of [false, true]) {
        if (occupied) {
          const runner = {
            ...play.before.players[0],
            id: "base",
            role: "runner" as const,
            base: 1,
          };
          play.before.players.push(runner);
          expect(sample(0.09).leadFoot.y).toBeLessThan(full.y - 0.07);
        }
        const foot = sample(RELEASE).leadFoot;
        for (const p of [0.19, 0.26, 0.32, 0.34, 0.4, 0.42]) {
          expect(sample(p).leadFoot.distanceTo(foot)).toBeLessThan(0.012);
        }
        const rubber = sample(0).backFoot;
        const landing = sample(0.45).backFoot;
        expect(landing.z).toBeLessThan(rubber.z - 1);
        expect(landing.y).toBeLessThan(rubber.y);
        for (const p of [0.46, 0.48, 0.5, 0.52, 0.55])
          expect(sample(p).backFoot.distanceTo(landing)).toBeLessThan(0.012);
        const halfway = sample(0.63).leadFoot;
        expect(halfway.z).toBeGreaterThan(foot.z + 0.5);
        expect(halfway.z).toBeLessThan(rubber.z - 0.45);
        expect(sample(0.68).leadFoot.distanceTo(halfway)).toBeLessThan(0.012);
        expect(sample(0.82).backFoot.distanceTo(rubber)).toBeLessThan(0.012);
        expect(sample(0.9).leadFoot.distanceTo(sample(0).leadFoot)).toBeLessThan(0.012);
      }
    } finally {
      dispose();
    }
  });
  it("drives the hips over the plant and swings the trail leg through before backing up", async () => {
    const fixture = await plate(handedness, "player-42");
    try {
      const trail = handedness === "R" ? "right" : "left";
      const lead = handedness === "R" ? "left" : "right";
      const point = (name: string) =>
        fixture.pitcher.getObjectByName(name)!.getWorldPosition(new Vector3());
      const lift = fixture.sample(0.058);
      expect(point(lead + "Shin").y).toBeGreaterThan(lift.leadFoot.y + 0.26);
      const finish = fixture.sample(0.265);
      expect(point("head").z).toBeLessThan(point("hips").z - 0.48);
      expect(finish.backFoot.y).toBeGreaterThan(1.05);
      // Check the skinned studs, not only the ankles, against the mound
      // profile in stadium/field.ts. Both soles should grip the slope.
      const landing = fixture.sample(0.42);
      fixture.pitcher.updateMatrixWorld(true);
      const shoe = fixture.pitcher.getObjectByName("Footwear") as SkinnedMesh;
      const vertex = new Vector3();
      const clearance = [Infinity, Infinity];
      for (let i = 0; i < shoe.geometry.attributes.position.count; i++) {
        shoe.getVertexPosition(i, vertex).applyMatrix4(shoe.matrixWorld);
        const radius = Math.hypot(vertex.x, vertex.z - MOUND[2]);
        const clay = 0.025 + 0.225 * Math.cos((Math.PI * (radius - 0.8)) / 3.9);
        const leg =
          vertex.distanceToSquared(landing.leadFoot) < vertex.distanceToSquared(landing.backFoot)
            ? 0
            : 1;
        clearance[leg] = Math.min(clearance[leg], vertex.y - clay);
      }
      for (const gap of clearance) expect(Math.abs(gap)).toBeLessThan(0.008);
      let previous = fixture.sample(RELEASE);
      let hips = point("hips");
      for (let i = 33; i <= 180; i++) {
        const frame = fixture.sample(i / 200);
        const center = point("hips");
        if (i <= 84) expect(center.z).toBeLessThanOrEqual(hips.z + 0.001);
        expect(center.y).toBeGreaterThan(0.94);
        expect(point(trail + "Shin").y).toBeGreaterThan(0.55);
        expect(
          Math.min(
            frame.backFoot.distanceTo(previous.backFoot),
            frame.leadFoot.distanceTo(previous.leadFoot),
          ),
        ).toBeLessThan(0.003);
        expect(center.distanceTo(hips)).toBeLessThan(0.05);
        previous = frame;
        hips = center;
      }
    } finally {
      fixture.dispose();
    }
  });
  it("keeps the baseball in the pitcher's hand through delivery and catches the return", async () => {
    const { sample, dispose } = await plate(handedness, "player-42");
    try {
      for (const p of [0, 0.075, 0.16, 0.35, 0.4, 0.505, 0.6, 0.655, 0.78, 0.91]) {
        for (const radians of sample(p).flexion)
          expect(radians, String(p)).toBeLessThan(Math.PI * 0.5);
      }
      for (const p of [0, 0.06, 0.1, 0.145, RELEASE]) {
        const frame = sample(p);
        expect(frame.pitcherHand.distanceTo(frame.ball), String(p)).toBeLessThan(0.085);
      }
      expect(sample(RELEASE).ball.x * (handedness === "L" ? -1 : 1)).toBeGreaterThan(0.12);
      expect(sample(0.34).ball.z).toBeGreaterThan(0);
      const receiving = sample(PITCH_CONTACT);
      expect(receiving.ball.z).toBeLessThan(-0.6);
      const settled = sample(0.4);
      expect(settled.ball.z).toBeLessThan(receiving.ball.z - 0.035);
      expect(settled.catcherMitt.distanceTo(settled.ball)).toBeLessThan(0.008);
      const transfer = sample(0.6);
      expect(transfer.catcherHand.distanceTo(transfer.ball)).toBeLessThan(0.085);
      expect(sample(0.8).ball.z).toBeGreaterThan(5);
      for (const p of [0.9, 0.91, 0.96, 0.999]) {
        const frame = sample(p);
        expect(frame.pitcherMitt.distanceTo(frame.ball), String(p)).toBeLessThan(0.008);
      }
      expect(sample(0.4)).toEqual(settled);
    } finally {
      dispose();
    }
  });
  it.each(["wide-18345", "toss-45585"])(
    "presents %s's pocket to the descending toss and gives with the catch",
    async (id) => {
      const fixture = await plate(handedness, id);
      try {
        // A short, broad build and a tall, narrow one both receive
        // the return above the chest from a right-handed catcher.
        fixture.play.before.players.find((p) => p.role === "catcher")!.handedness = "R";
        const { sample } = fixture;
        const incoming = sample(RETURN_CATCH - 0.001).ball;
        const contact = sample(RETURN_CATCH);
        const mitt = fixture.pitcher.getObjectByName("fieldingGlove")!;
        const face = () => new Vector3(0, 0, 1).transformDirection(mitt.matrixWorld);
        const joint = (name: string) =>
          fixture.pitcher.getObjectByName(name)!.getWorldPosition(new Vector3());
        const side = handedness === "R" ? "left" : "right";
        const chest = joint("upperChest");
        expect(contact.pitcherMitt.y - chest.y).toBeGreaterThan(0.12);
        expect(chest.z - contact.pitcherMitt.z).toBeGreaterThan(0.35);
        expect(face().angleTo(incoming.sub(contact.ball))).toBeLessThan(0.05);
        expect(new Vector3(0, 1, 0).transformDirection(mitt.matrixWorld).y).toBeGreaterThan(0.85);
        const give = sample(RETURN_CATCH + 0.035);
        expect(give.pitcherMitt.z - contact.pitcherMitt.z).toBeGreaterThan(0.04);
        expect(contact.pitcherMitt.y - give.pitcherMitt.y).toBeGreaterThan(0.04);
        let previous: Vector3 | undefined;
        for (let i = -32; i <= 24; i++) {
          const p = RETURN_CATCH + i / 400;
          const frame = sample(p);
          const normal = face();
          if (previous) expect(normal.angleTo(previous)).toBeLessThan(0.3);
          previous = normal;
          if (i >= 0) expect(frame.pitcherMitt.distanceTo(frame.ball)).toBeLessThan(0.002);
          if (p > 0.94) continue;
          const wrist = joint(side + "Hand");
          const forearm = wrist.clone().sub(joint(side + "Forearm"));
          expect(forearm.angleTo(joint(side + "Finger3_1").sub(wrist))).toBeLessThan(1.42);
        }
        expect(sample(RETURN_CATCH)).toEqual(contact);
      } finally {
        fixture.dispose();
      }
    },
  );
  it("holds the same set through the return, idle breathing and next pitch", async () => {
    const fixture = await plate(handedness, "actor-126");
    try {
      const { sample } = fixture;
      const set = sample(0);
      const side = handedness === "R" ? "right" : "left";
      const mitt = handedness === "R" ? "left" : "right";
      const joint = (name: string) =>
        fixture.pitcher.getObjectByName(name)!.getWorldPosition(new Vector3());
      // The glove folds alongside the ribs without folding the wrist back.
      for (let ms = 900; ms <= 1350; ms += 10) {
        sample(broadcastProgressAtElapsed(6500, fixture.play, ms));
        const wrist = joint(mitt + "Hand");
        const forearm = wrist.clone().sub(joint(mitt + "Forearm"));
        const fingers = joint(mitt + "Finger3_1").sub(wrist);
        expect(forearm.angleTo(fingers), String(ms)).toBeLessThan(1.18);
      }
      // Recover with the arm hanging, even while stepping back onto the rubber.
      for (let i = 70; i <= 97; i++) {
        sample(i / 100);
        const shoulder = joint(side + "UpperArm");
        const elbow = joint(side + "Forearm");
        expect(shoulder.y - elbow.y, String(i)).toBeGreaterThan(0.145);
      }
      for (const frame of [sample(0.999), ...[0, 0.25, 0.5, 0.75].map((idle) => sample(1, idle))]) {
        expect(frame.catcherHand.distanceTo(set.catcherHand)).toBeLessThan(0.015);
        expect(frame.catcherMitt.distanceTo(set.catcherMitt)).toBeLessThan(0.008);
        expect(frame.pitcherMitt.distanceTo(set.pitcherMitt)).toBeLessThan(0.008);
        expect(frame.palm.distanceTo(set.palm)).toBeLessThan(0.008);
        expect(frame.pitcherHand.distanceTo(set.pitcherHand)).toBeLessThan(0.015);
      }
    } finally {
      fixture.dispose();
    }
  });

  it("keeps the elbow below the shoulder as the hands separate and lifts the forearm with it", async () => {
    const fixture = await plate(handedness, "actor-126");
    try {
      const side = handedness === "R" ? "right" : "left";
      const point = (name: string) =>
        fixture.pitcher.getObjectByName(side + name)!.getWorldPosition(new Vector3());
      for (const stretch of [false, true]) {
        if (stretch)
          fixture.play.before.players.push({
            ...fixture.play.before.players[0],
            id: "runner",
            role: "runner",
            base: 1,
          });
        let bottom = Infinity;
        let depth = 0;
        let rise = 0;
        for (let ms = 455; ms <= 1000; ms += 5) {
          const { palm } = fixture.sample(broadcastProgressAtElapsed(6500, fixture.play, ms));
          const shoulder = point("UpperArm");
          const elbow = point("Forearm");
          if (palm.y < bottom) {
            bottom = palm.y;
            depth = shoulder.y - elbow.y;
          }
          rise = Math.max(rise, elbow.y - palm.y);
        }
        // A hand orbiting a high elbow can clear the torso and still
        // look like a windmill from the centre-field camera.
        expect(depth).toBeGreaterThan(0.125);
        expect(rise).toBeLessThan(0.14);
      }
    } finally {
      fixture.dispose();
    }
  });

  it("circles the throwing hip without folding the wrist behind the jersey", async () => {
    const fixture = await plate(handedness, "actor-126");
    try {
      const side = handedness === "R" ? "right" : "left";
      for (const stretch of [false, true]) {
        if (stretch)
          fixture.play.before.players.push({
            ...fixture.play.before.players[0],
            id: "runner",
            role: "runner",
            base: 1,
          });
        let low = 0;
        for (let i = 65; i <= 160; i++) {
          const { ball, palm, flexion } = fixture.sample(i / 1000);
          const model = fixture.pitcher;
          const chest = model.getObjectByName("upperChest")!;
          const joint = (name: string) =>
            chest.worldToLocal(model.getObjectByName(side + name)!.getWorldPosition(new Vector3()));
          const shoulder = joint("UpperArm");
          const elbow = joint("Forearm");
          expect(ball.distanceTo(palm), String(i)).toBeLessThan(0.002);
          expect(flexion[0], String(i)).toBeLessThan(1.25);
          // Use the moving shirt plane. A correct backswing travels away
          // from the plate, but never behind the lower back.
          const hand = chest.worldToLocal(palm);
          if (hand.y < shoulder.y) {
            low++;
            expect(hand.z, String(i)).toBeGreaterThan(shoulder.z - 0.1);
            expect(elbow.z, String(i)).toBeGreaterThan(shoulder.z - 0.06);
          }
        }
        expect(low).toBeGreaterThan(20);
      }
    } finally {
      fixture.dispose();
    }
  });

  it("keeps the low throwing elbow on the same arc as the ball clears the glove", async () => {
    const fixture = await plate(handedness, "actor-126");
    try {
      const side = handedness === "R" ? "right" : "left";
      const elbow = () =>
        fixture.pitcher.getObjectByName(side + "Forearm")!.getWorldPosition(new Vector3());
      fixture.sample(0.055);
      let previous = elbow();
      for (let i = 56; i <= 94; i++) {
        const frame = fixture.sample(i / 1000);
        const next = elbow();
        expect(next.distanceTo(previous), String(i)).toBeLessThan(0.075);
        expect(frame.flexion[0]).toBeLessThan(1.25);
        previous = next;
      }
      const release = fixture.sample(RELEASE);
      const shoulder = fixture.pitcher
        .getObjectByName(side + "UpperArm")!
        .getWorldPosition(new Vector3());
      expect(release.ball.z).toBeLessThan(shoulder.z - 0.36);
      expect(release.ball.distanceTo(shoulder)).toBeGreaterThan(0.54);
    } finally {
      fixture.dispose();
    }
  });
  it("keeps the delivery on a comebacker and hands the ball to the fielding glove", async () => {
    const { sample, play, dispose } = await plate(handedness, "player-42");
    try {
      play.kind = "groundout";
      play.contact = "ground";
      const before = sample(PITCH_CONTACT - 0.00001);
      const after = sample(PITCH_CONTACT);
      for (const key of ["leadFoot", "backFoot", "pitcherHand", "pitcherMitt"] as const)
        expect(before[key].distanceTo(after[key]), key).toBeLessThan(0.008);
      const field = sample(0.69);
      expect(field.pitcherMitt.distanceTo(field.ball)).toBeLessThan(0.008);
      expect(sample(PITCH_CONTACT)).toEqual(after);
    } finally {
      dispose();
    }
  });
  it("stays ready for a live ball and skips an intentional walk's windup", async () => {
    const { sample, play, dispose } = await plate(handedness, "player-42");
    try {
      // A complete defense keeps the pitcher off the warning track and
      // gives the catcher a middle infielder on a throw to second.
      const field = createBroadcastSnapshot(createFreshGameState(["away", "home"]));
      play.before.players.push(...field.players.filter((player) => player.role === "fielder"));
      play.stealBase = 2;
      for (const kind of ["foul", "home-run", "steal", "caught-stealing"] as const) {
        play.kind = kind;
        const ready = sample(0.54);
        const hold = sample(0.7);
        expect(ready.backFoot.z).toBeLessThan(17.4);
        expect(hold.backFoot.distanceTo(ready.backFoot)).toBeLessThan(0.005);
        expect(hold.leadFoot.distanceTo(ready.leadFoot)).toBeLessThan(0.005);
        const end = broadcastElapsedAtProgress(6500, play, 1);
        const late = sample(broadcastProgressAtElapsed(6500, play, end - 1600));
        expect(late.backFoot.distanceTo(ready.backFoot)).toBeLessThan(0.005);
        const reset = sample(broadcastProgressAtElapsed(6500, play, end - 90));
        expect(reset.leadFoot.z).toBeGreaterThan(18.35);
      }
      play.kind = "walk";
      expect(sample(0.9).pitcherMitt.distanceTo(sample(0.9).ball)).toBeLessThan(0.008);
      play.intentionalWalk = true;
      expect(sample(0.1).leadFoot).toEqual(sample(0.3).leadFoot);
    } finally {
      dispose();
    }
  });
  it.each(["player-42", "short", "long", "A", "Wild", "actor-45", "actor-126"])(
    "lands all takes and swinging misses in %s's mitt",
    async (id) => {
      const { sample, play, dispose } = await plate(handedness, id);
      try {
        // Force a low backhand curveball for each throwing side.
        play.before.pitchKey = handedness === "L" ? 164 : 151;
        if (id.startsWith("actor-")) {
          play.before.players.push({
            ...play.before.players[0],
            id: "base",
            role: "runner",
            base: 1,
          });
        }
        let largest = 0,
          worst = 0;
        for (let index = 0; index <= 132; index++) {
          const p = (RELEASE * index) / 132;
          const frame = sample(p);
          const error = frame.palm.distanceTo(frame.ball);
          if (error > largest) {
            largest = error;
            worst = p;
          }
        }
        expect(largest, id + " worst at " + worst).toBeLessThan(0.008);
        for (const p of [0.095, 0.125, 0.135, 0.138, 0.14, 0.15, RELEASE]) {
          const { palm, ball } = sample(p);
          expect(palm.distanceTo(ball), id + " " + p).toBeLessThan(0.008);
        }
        for (const kind of [
          "called-strike",
          "swinging-strike",
          "strikeout",
          "ball",
          "walk",
        ] as const) {
          play.kind = kind;
          play.swung = kind === "swinging-strike";
          for (const pitchType of ["slider", "curveball", "changeup", "fastball"] as const) {
            play.pitchType = pitchType;
            const frame = sample(PITCH_CONTACT);
            if (kind === "called-strike" && pitchType === "curveball") {
              expect(frame.ball.x * (handedness === "L" ? 1 : -1)).toBeGreaterThan(0.18);
              expect(frame.ball.y).toBeLessThan(0.65);
            }
            expect(frame.catcherMitt.distanceTo(frame.ball), kind + " " + pitchType).toBeLessThan(
              0.008,
            );
          }
        }
      } finally {
        dispose();
      }
    },
  );
  it("receives the corners and cushions the ball with a tall, narrow catcher", async () => {
    const { sample, play, dispose } = await plate(handedness, "build-5139");
    try {
      // Lower left, lower right, upper left and upper right for this matchup.
      for (const [pitchType, keys] of [
        ["curveball", [151, 164, 78, 143]],
        ["slider", [246, 161, 1, 136]],
        ["changeup", [127, 72, 190, 177]],
        ["fastball", [242, 240, 8, 175]],
      ] as const) {
        play.pitchType = pitchType;
        for (const key of keys) {
          play.before.pitchKey = key;
          for (const p of [PITCH_CONTACT, PITCH_CONTACT + 0.02, PITCH_CONTACT + 0.041]) {
            const { ball, catcherMitt } = sample(p);
            const label = `${pitchType} #${key} at ${p}`;
            expect(catcherMitt.distanceTo(ball), label).toBeLessThan(0.008);
          }
        }
      }
    } finally {
      dispose();
    }
  });
});
