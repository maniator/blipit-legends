import { Line3, type Mesh, Quaternion, Triangle, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { GATHER_SHARE } from "../model/actionClock";
import { assignments } from "../model/coverage";
import { sampleBroadcastPlay } from "../model/movement";
import { broadcastElapsedAtProgress, broadcastProgressAtElapsed } from "../model/play";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { BROADCAST_REALISTIC_PACE_MS as speed } from "../pacingConstants";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each([
  [212, "triple", "deep", "p_fix_away_7"],
  [199, "double", "fly", "p_fix_home_6"],
] as const)(
  "loads side-on and leads the cutoff throw with the hips after pickup #%i",
  async (pitchKey, kind, contact, id) => {
    const play = event(game, { ...game, pitchKey }, { kind, contact });
    play.before.teams = ["ct_fixture_away_00", "ct_fixture_home_00"];
    const [a] = assignments(play);
    expect(!!a.run?.carom).toBe(kind === "triple");
    const release = a.releaseAt!;
    const exchange = a.catchAt + GATHER_SHARE * (release - a.catchAt);
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      for (const handedness of ["L", "R"] as const) {
        Object.assign(a.player, { id, handedness });
        const actor = factory.createCharacter({ ...a.player, color: "#234567" });
        const group = actor.group;
        const joint = (name: string) =>
          group.worldToLocal(group.getObjectByName(name)!.getWorldPosition(new Vector3()));
        const lead = handedness === "R" ? "left" : "right";
        const back = handedness === "R" ? "right" : "left";
        const yaw = (name: string) => {
          const span = joint(lead + name).sub(joint(back + name));
          return Math.atan2(-span.z, Math.abs(span.x));
        };
        const sample = (phase: number) => {
          const p =
            phase < 0.58
              ? exchange + (release - exchange) * (phase / 0.58)
              : release + 0.035 * ((phase - 0.58) / 0.42);
          const frame = sampleBroadcastPlay(play, p);
          const f = frame.players.find((player) => player.id === id)!;
          group.position.fromArray(f.position);
          group.rotation.y = f.heading;
          actor.setAnimation(f.motion, f.motionProgress, f.hands, f.strideWeight, f.defense);
          const forward = group.getObjectByName("neck")!.getWorldDirection(new Vector3());
          const track = new Vector3(...f.defense!.track!).sub(group.localToWorld(joint("neck")));
          expect(forward.angleTo(track)).toBeLessThan(0.08);
          if (phase <= 0.58)
            expect(
              new Vector3(...actor.ballPosition!()!).distanceTo(new Vector3(...frame.ball)),
            ).toBeLessThan(0.008);
          return {
            belt: yaw("Thigh"),
            shoulders: yaw("UpperArm"),
            glove: group
              .getObjectByName("fieldingGlove")!
              .localToWorld(new Vector3(0, 0.105, 0.083)),
            wrist: joint(back + "Hand"),
            elbow: joint(back + "Forearm"),
            ankle: joint(back + "Foot"),
            plant: group.localToWorld(joint(lead + "Foot")),
          };
        };
        const loaded = sample(0.32);
        expect(loaded.shoulders).toBeLessThan(-0.8);
        const drive = sample(0.46);
        expect(drive.belt).toBeGreaterThan(0.1);
        expect(drive.shoulders).toBeLessThan(-0.2);
        expect(drive.elbow.z - drive.wrist.z).toBeGreaterThan(0.1);
        const throwAt = sample(0.58);
        expect(throwAt.shoulders).toBeGreaterThan(0.45);
        expect(throwAt.ankle.z).toBeLessThan(-0.3);
        expect(loaded.glove.y - throwAt.glove.y).toBeGreaterThan(0.2);
        const through = sample(0.67);
        expect(through.plant.distanceTo(drive.plant)).toBeLessThan(0.008);
        expect(through.shoulders).toBeGreaterThan(throwAt.shoulders);
        expect(through.wrist.x * (handedness === "R" ? 1 : -1)).toBeGreaterThan(0.12);
        expect(through.wrist.y).toBeLessThan(1);
        expect(Math.abs(sample(1).shoulders)).toBeLessThan(0.05);
        expect(sample(0.46)).toEqual(drive);
        actor.dispose();
      }
    } finally {
      factory.dispose();
    }
  },
);

it.each(["R", "L"] as const)(
  "keeps a %s-handed carom pickup attached through the turn, transfer and throw",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const actor = factory.createCharacter({
      role: "fielder",
      id: "relay",
      name: "Relay",
      handedness,
      color: "#224477",
      number: 9,
    });
    try {
      for (const pitchKey of [1, 9, 15, 29, 44]) {
        const play = event(game, { ...game, pitchKey }, { kind: "triple", contact: "deep" });
        for (const player of play.before.players) player.handedness = handedness;
        const [outfielder, cutoff] = assignments(play);
        expect(outfielder.run?.carom).toBeDefined();
        for (const step of [outfielder, cutoff]) {
          let plant: Vector3 | undefined;
          for (let i = 0; i <= 30; i++) {
            const p = step.catchAt + (i * ((step.releaseAt ?? 0.994) - step.catchAt)) / 30;
            const frame = sampleBroadcastPlay(play, p);
            const pose = frame.players.find((a) => a.id === step.player.id)!;
            actor.group.position.fromArray(pose.position);
            actor.group.rotation.y = pose.heading;
            actor.setAnimation(
              pose.motion,
              pose.motionProgress,
              pose.hands,
              pose.strideWeight,
              pose.defense,
            );
            expect(pose.hands?.holding).toBeDefined();
            const socket = new Vector3(...actor.ballPosition!()!);
            expect(
              socket.distanceTo(new Vector3(...frame.ball)),
              [pitchKey, p].join(" "),
            ).toBeLessThan(0.008);
            if (step !== outfielder || i < 26) continue;
            const lead = handedness === "R" ? "leftFoot" : "rightFoot";
            const foot = actor.group.getObjectByName(lead)!.getWorldPosition(new Vector3());
            plant ??= foot;
            expect(foot.distanceTo(plant)).toBeLessThan(0.008);
            expect(foot.y).toBeCloseTo(0.086, 1);
            if (i === 30) {
              expect(pose.defense?.returnStep).toBeGreaterThan(0.55);
              const rear = handedness === "L" ? "leftFoot" : "rightFoot";
              const drive = actor.group.getObjectByName(rear)!.getWorldPosition(new Vector3());
              expect(drive.y).toBeGreaterThan(0.24);
            }
          }
        }
      }
    } finally {
      actor.dispose();
      factory.dispose();
    }
  },
);

it.each([
  [69, "double", "deep", "p_fix_home_8", "L"],
  [132, "triple", "deep", "p_fix_home_8", "L"],
  [185, "triple", "line", "p_14_L2", "R"],
  // Reuse the same carom with a tall, narrow build close to full reach.
  [185, "triple", "line", "carom15-144023", "R"],
] as const)(
  "fields the wall return on #%i through the open web",
  async (pitchKey, kind, contact, id, handedness) => {
    const play = event(game, { ...game, pitchKey }, { kind, contact });
    play.before.teams = pitchKey === 185 ? ["ct_test_28", "ct_test_14"] : ["LAK", "RIV"];
    const [a] = assignments(play);
    expect(a.run?.carom).toBeDefined();
    Object.assign(a.player, { id, handedness });
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const actor = factory.createCharacter(a.player);
    try {
      const glove = actor.group.getObjectByName("fieldingGlove") as Mesh;
      const faces = glove.geometry.index!;
      const vertices = Array.from(
        { length: glove.geometry.attributes.position.count },
        () => new Vector3(),
      );
      const triangle = new Triangle();
      const nearest = new Vector3();
      const at = broadcastElapsedAtProgress(speed, play, a.catchAt);
      for (const ms of [-60, -40, -32, -28, -24, -20, -15, -8, -1, 0]) {
        const frame = sampleBroadcastPlay(
          play,
          ms ? broadcastProgressAtElapsed(speed, play, at + ms) : a.catchAt,
        );
        const f = frame.players.find((p) => p.id === id)!;
        actor.group.position.fromArray(f.position);
        actor.group.rotation.y = f.heading;
        actor.setAnimation(f.motion, f.motionProgress, f.hands, f.strideWeight, f.defense);
        actor.group.updateMatrixWorld(true);
        expect(f.hands?.holding).toBe(ms === 0 ? "glove" : undefined);
        // Check the actual curved pocket and lacing against the 37 mm
        // ball. Testing the socket alone misses contact at the fingertips.
        const ball = new Vector3(...frame.ball);
        let floor = Infinity;
        vertices.forEach((point, i) => {
          glove.getVertexPosition(i, point).applyMatrix4(glove.matrixWorld);
          floor = Math.min(floor, point.y);
        });
        expect(floor, "warning track at " + ms).toBeGreaterThan(0.018);
        let distance = Infinity;
        for (let i = 0; i < faces.count; i += 3) {
          triangle.setFromPointsAndIndices(
            vertices,
            faces.getX(i),
            faces.getX(i + 1),
            faces.getX(i + 2),
          );
          distance = Math.min(
            distance,
            triangle.closestPointToPoint(ball, nearest).distanceTo(ball),
          );
        }
        expect(distance, "leather at " + ms).toBeGreaterThan(0.037);
        if (!ms) {
          expect(glove.getWorldDirection(new Vector3()).y).toBeLessThan(-0.1);
          expect(new Vector3(...actor.ballPosition!()!).distanceTo(ball)).toBeLessThan(0.008);
        }
      }
    } finally {
      actor.dispose();
      factory.dispose();
    }
  },
);

it.each([
  [132, "triple", "deep", "p_fix_home_8", "L"],
  [185, "triple", "line", "p_14_L2", "R"],
  [8, "single", "ground", "p_fix_home_7", "R"],
  [159, "double", "deep", "carom15-226097", "R"],
  [116, "double", "deep", "carom15-226097", "L"],
  [81, "single", "ground", "p_fix_home_7", "R"],
  [190, "single", "fly", "p_14_L2", "R"],
] as const)(
  "keeps both forearms clear of the thighs from the last stride through recovery on #%i",
  async (pitchKey, kind, contact, id, handedness) => {
    const play = event(game, { ...game, pitchKey }, { kind, contact });
    play.before.teams =
      pitchKey === 159
        ? ["ct_fixture_away_00", "ct_fixture_home_00"]
        : pitchKey === 185 || pitchKey === 190
          ? ["ct_test_28", "ct_test_14"]
          : ["LAK", "RIV"];
    const [a] = assignments(play);
    expect(a.run).toBeDefined();
    expect(!!a.releaseAt).toBe(kind !== "single");
    Object.assign(a.player, { id, handedness });
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const actor = factory.createCharacter(a.player);
    const joint = (name: string) => actor.group.getObjectByName(name)!;
    const at = broadcastElapsedAtProgress(speed, play, a.catchAt);
    // At progress 1 the broadcast has already returned to the next setup.
    const end = kind === "single" ? broadcastElapsedAtProgress(speed, play, 1) - at : 660;
    const plants = new Map<string, Vector3>();
    try {
      for (let ms = -400; ms < end; ms += 20) {
        const p = ms ? broadcastProgressAtElapsed(speed, play, at + ms) : a.catchAt;
        const frame = sampleBroadcastPlay(play, p);
        const f = frame.players.find((player) => player.id === id)!;
        actor.group.position.fromArray(f.position);
        actor.group.rotation.y = f.heading;
        actor.setAnimation(f.motion, f.motionProgress, f.hands, f.strideWeight, f.defense);
        if (kind === "single" && ms >= 0)
          expect(
            new Vector3(...actor.ballPosition!()!).distanceTo(new Vector3(...frame.ball)),
          ).toBeLessThan(0.001);
        // A correct ball socket can still leave the lower arm inside the thigh.
        // Allow room for the forearm and the trouser leg, even on a held single.
        for (const side of ["left", "right"]) {
          const point = (name: string) => joint(side + name).getWorldPosition(new Vector3());
          if (kind === "single" && ms >= 0) {
            const foot = point("Foot");
            if (ms === 0) plants.set(side, foot);
            else expect(foot.distanceTo(plants.get(side)!)).toBeLessThan(0.001);
          }
          const thigh = new Line3(point("Thigh"), point("Shin"));
          const arm = new Line3(point("Forearm"), point("Hand"));
          for (const u of [0, 0.25, 0.5, 0.75, 1]) {
            const sample = arm.at(u, new Vector3());
            const nearest = thigh.closestPointToPoint(sample, true, new Vector3());
            expect(nearest.distanceTo(sample), side + " arm clearance at " + ms).toBeGreaterThan(
              0.125,
            );
          }
        }
        if (ms !== 0) continue;
        const feet = ["leftFoot", "rightFoot"].map(joint);
        const prints = feet.map((foot) => ({
          position: foot.getWorldPosition(new Vector3()),
          rotation: foot.getWorldQuaternion(new Quaternion()),
        }));
        actor.setAnimation(
          f.motion,
          f.motionProgress,
          { ...f.hands, scoop: 0 },
          f.strideWeight,
          f.defense,
        );
        feet.forEach((foot, i) => {
          expect(foot.getWorldPosition(new Vector3()).distanceTo(prints[i].position)).toBeLessThan(
            0.00001,
          );
          expect(
            foot
              .getWorldQuaternion(new Quaternion())
              .normalize()
              .angleTo(prints[i].rotation.normalize()),
          ).toBeLessThan(0.00001);
        });
      }
    } finally {
      actor.dispose();
      factory.dispose();
    }
  },
);

it.each([
  [104, "fly", "p_fix_home_7", "R"],
  [147, "line", "p_fix_away_7", "L"],
] as const)(
  "braces the straight return to the cutoff on #%i",
  async (pitchKey, contact, id, handedness) => {
    const play = event(game, { ...game, pitchKey }, { kind: "double", contact });
    play.before.teams = ["LAK", "RIV"];
    const [a] = assignments(play);
    expect(a.run).toBeDefined();
    expect(a.run?.carom).toBeUndefined();
    Object.assign(a.player, { id, handedness });
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const actor = factory.createCharacter(a.player);
    const lead = handedness === "R" ? "left" : "right";
    const trail = handedness === "R" ? "right" : "left";
    const joint = (name: string) =>
      actor.group.getObjectByName(name)!.getWorldPosition(new Vector3());
    const sample = (gather: number) => {
      const p = a.catchAt + (a.releaseAt! - a.catchAt) * gather;
      const f = sampleBroadcastPlay(play, p).players.find((player) => player.id === id)!;
      actor.group.position.fromArray(f.position);
      actor.group.rotation.y = f.heading;
      actor.setAnimation(f.motion, f.motionProgress, f.hands, f.strideWeight, f.defense);
      return {
        front: joint(lead + "Foot"),
        back: joint(trail + "Foot"),
        knee: joint(trail + "Shin"),
      };
    };
    try {
      const pickup = sample(0);
      const brace = sample(GATHER_SHARE);
      expect(sample(0.22).back.y - brace.back.y).toBeGreaterThan(0.045);
      for (const g of [0.02, 0.1, 0.22, 0.32, 0.4, 0.48]) {
        expect(sample(g).front.distanceTo(pickup.front)).toBeLessThan(0.005);
      }
      // During the handoff and stride the throwing foot takes the load.
      for (const g of [0.39, 0.48, 0.56, 0.64, 0.71]) {
        expect(sample(g).back.distanceTo(brace.back)).toBeLessThan(0.005);
      }
      expect(sample(0.64).front.y - pickup.front.y).toBeGreaterThan(0.1);
      expect(
        sample(GATHER_SHARE - 1e-7).knee.distanceTo(sample(GATHER_SHARE + 1e-7).knee),
      ).toBeLessThan(0.001);
    } finally {
      actor.dispose();
      factory.dispose();
    }
  },
);
