import { type Mesh, Quaternion, type SkinnedMesh, Triangle, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { ATTEMPT, attemptPhase, attemptTime } from "../model/actionClock";
import { BAG_SIZE, BAG_TOP, INFIELD_HEIGHT } from "../model/field";
import { sampleBroadcastPlay } from "../model/movement";
import { event, game } from "../model/transitionFixtures.testHelpers";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

it.each(["R", "L"] as const)(
  "keeps both %s palms outside the solid base before the tag and through the push-up",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    try {
      for (const id of ["p_fix_home_9", "broadcast:anonymous-runner"]) {
        const actor = factory.createCharacter({
          id,
          role: "runner",
          handedness,
          name: "Runner",
          number: 6,
          color: "#224477",
        });
        const { group } = actor;
        const skin = group.getObjectByName("Skin") as SkinnedMesh;
        const { position, skinIndex } = skin.geometry.attributes;
        const fingers = Array.from({ length: position.count }, (_, i) => i).filter((i) =>
          /Hand|Finger/.test(skin.skeleton.bones[skinIndex.getX(i)].name),
        );
        const point = new Vector3();
        for (const onBag of [true, false]) {
          // The runner is aligned with the base. A caught attempt ends
          // 36 cm short of center, with the fingertips nearest the edge.
          group.position.z = onBag ? 0 : -0.36;
          for (const p of [0.7, 0.72, 0.775, 0.82, 0.845, 0.864, 0.884, 0.89, 0.903, 0.915, 0.93]) {
            actor.setAnimation("slide", p, { slide: { style: "headfirst", stride: 0.83, onBag } });
            group.updateMatrixWorld(true);
            let gap = Infinity;
            for (const i of fingers) {
              skin.getVertexPosition(i, point).applyMatrix4(skin.matrixWorld);
              gap = Math.min(
                gap,
                Math.max(
                  Math.max(Math.abs(point.x), Math.abs(point.z)) - BAG_SIZE / 2,
                  point.y - BAG_TOP,
                ),
              );
            }
            const label = [id, onBag, p].join(" ");
            expect(gap, label).toBeGreaterThan(onBag ? 0 : 0.005);
            if (onBag && p >= 0.72 && p <= 0.89) expect(gap, label).toBeLessThan(0.006);
          }
        }

        // A solved ankle can keep its center still but snap its studs
        // through a visible arc when it takes over from the pose.
        for (const style of ["headfirst", "feet-first"] as const) {
          const seam = style === "headfirst" ? 0.803 : 0.19;
          const sample = (p: number) => {
            actor.setAnimation("slide", p, { slide: { style, stride: 0.83, onBag: true } });
            return ["left", "right"].map((side) => {
              const orientation = new Quaternion();
              for (const joint of ["hips", side + "Thigh", side + "Shin", side + "Foot"])
                orientation.multiply(group.getObjectByName(joint)!.quaternion);
              return orientation.normalize();
            });
          };
          const before = sample(seam - 0.00001),
            after = sample(seam + 0.00001);
          before.forEach((q, i) => expect(q.angleTo(after[i]), style).toBeLessThan(0.001));
        }
        actor.dispose();
      }
    } finally {
      factory.dispose();
    }
  },
);

function surface(mesh: Mesh) {
  return Array.from({ length: mesh.geometry.attributes.position.count }, (_, i) =>
    mesh.getVertexPosition(i, new Vector3()).applyMatrix4(mesh.matrixWorld),
  );
}

it.each(["R", "L"] as const)(
  "sweeps the %s mitt outside the hooking cleat at third and steps back on the clay",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const id = "p_fix_away_7";
    const state: typeof game = { ...game, baseLayout: [0, 1, 0], baseRunnerIds: [null, id, null] };
    const play = event(state, state, { kind: "caught-stealing", targetBase: 3 });
    for (const player of play.before.players) {
      player.handedness = handedness;
      if (player.slot === "3B") player.id = "p_fix_home_4";
    }
    const tag = attemptTime(play.kind, ATTEMPT.tag);
    const at = (ms: number) => {
      const { players, ball } = sampleBroadcastPlay(play, attemptPhase(play.kind, tag + ms));
      return {
        r: players.find((a) => a.attempt)!,
        f: players.find((a) => a.defense?.role === "cover")!,
        ball,
      };
    };
    const { r, f } = at(0);
    expect(r.hands?.slide?.hook).toBe(true);
    const runner = factory.createCharacter(r),
      cover = factory.createCharacter(f);
    const boots = runner.group.getObjectByName("Footwear") as SkinnedMesh;
    const cleats = cover.group.getObjectByName("Footwear") as SkinnedMesh;
    const glove = cover.group.getObjectByName("fieldingGlove") as Mesh;
    const point = new Vector3(),
      triangle = new Triangle();
    try {
      for (const ms of [
        -110, -85, -72, -60, -45, -20, 0, 100, 310, 550, 615, 680, 905, 1300, 1490,
      ]) {
        const { r, f, ball } = at(ms);
        for (const [actor, pose] of [
          [runner, r],
          [cover, f],
        ] as const) {
          actor.group.position.fromArray(pose.position);
          actor.group.rotation.y = pose.heading;
          actor.setAnimation(
            pose.motion,
            pose.motionProgress,
            pose.hands,
            pose.strideWeight,
            pose.defense,
          );
          actor.group.updateMatrixWorld(true);
        }
        const center = new Vector3(...cover.ballPosition!()!);
        expect(center.distanceTo(new Vector3(...ball)), "held at " + ms).toBeLessThan(0.001);
        const low = Math.min(...surface(cleats).map((vertex) => vertex.y));
        expect(Math.abs(low - INFIELD_HEIGHT), "support at " + ms).toBeLessThan(0.003);
        if (ms > 0) continue;
        const index = boots.geometry.index!;
        const vertices = surface(boots);
        let clearance = Infinity,
          leather = Infinity;
        const web = ms === 0 ? surface(glove) : [];
        for (let i = 0; i < index.count; i += 3) {
          triangle.set(
            vertices[index.getX(i)],
            vertices[index.getX(i + 1)],
            vertices[index.getX(i + 2)],
          );
          const distance = triangle.closestPointToPoint(center, point).distanceTo(center);
          clearance = Math.min(clearance, distance);
          if (distance < 0.2)
            for (const v of web) {
              leather = Math.min(leather, triangle.closestPointToPoint(v, point).distanceTo(v));
            }
        }
        expect(clearance, "ball to shoe at " + ms).toBeGreaterThan(0.037);
        if (!ms) expect(leather, "leather at the tag").toBeLessThan(0.003);
      }
    } finally {
      runner.dispose();
      cover.dispose();
      factory.dispose();
    }
  },
);
