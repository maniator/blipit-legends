import { Line3, type Object3D, Quaternion, type SkinnedMesh, Vector3 } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { BAG_SIZE, BAG_TOP, INFIELD_HEIGHT } from "../model/field";
import { loadCharacterFactory } from "./index";
import { loadExport, mockPlayerTextures } from "./rigFixture.testHelpers";

beforeEach(mockPlayerTextures);
afterEach(() => vi.restoreAllMocks());

// Sample the visible surfaces. A correctly placed joint can still leave
// the runner hovering over the clay, or bury a toe in the pad.
function lowest(group: Object3D, part: string, include: (bone: string, y: number) => boolean) {
  const mesh = group.getObjectByName(part) as SkinnedMesh;
  const { position, skinIndex } = mesh.geometry.attributes;
  const indices: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const bone = mesh.skeleton.bones[skinIndex.getX(i)];
    if (include(bone.name, position.getY(i))) indices.push(i);
  }
  const point = new Vector3();
  return () => {
    let floor = Infinity;
    for (const i of indices)
      floor = Math.min(floor, mesh.getVertexPosition(i, point).applyMatrix4(mesh.matrixWorld).y);
    return floor;
  };
}

it.each(["R", "L"] as const)(
  "keeps both %s cleats clear of the solid pad and the trailing sole on the dirt",
  async (handedness) => {
    vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
    const factory = await loadCharacterFactory();
    const actor = factory.createCharacter({
      role: "runner",
      id: "p_fix_home_7",
      name: "Alvarez",
      handedness,
      number: 38,
      color: "#771166",
    });
    const shoes = actor.group.getObjectByName("Footwear") as SkinnedMesh;
    const lead = handedness === "R" ? "left" : "right";
    const ankle = actor.group.getObjectByName(lead + "Foot")!;
    const seat = lowest(actor.group, "Uniform", (_, y) => y > 0.72 && y < 0.95);
    const point = new Vector3();
    try {
      for (const style of ["headfirst", "feet-first"] as const) {
        for (const hook of style === "headfirst" ? [false] : [false, true]) {
          for (const onBag of [true, false]) {
            actor.group.position.z = onBag ? 0 : -0.36;
            let inside = 0,
              support = 0;
            for (const p of [0.55, 0.72, 0.82, 0.865, 0.89, 0.92, 0.95, 0.97, 0.985, 1]) {
              actor.setAnimation("slide", p, { slide: { style, hook, stride: 0.83, onBag } });
              actor.group.updateMatrixWorld(true);
              if (style === "feet-first" && (p === 0.55 || p === 0.72))
                expect(Math.abs(seat() - INFIELD_HEIGHT), "seat at " + p).toBeLessThan(0.009);
              let floor = Infinity;
              for (let i = 0; i < shoes.geometry.attributes.position.count; i++) {
                shoes.getVertexPosition(i, point).applyMatrix4(shoes.matrixWorld);
                if (Math.max(Math.abs(point.x), Math.abs(point.z)) < BAG_SIZE / 2)
                  inside = Math.max(inside, BAG_TOP - point.y);
                floor = Math.min(floor, point.y);
              }
              support = Math.max(support, Math.abs(floor - INFIELD_HEIGHT));
              if (style === "feet-first" && p === (onBag ? 0.82 : 0.72))
                expect
                  .soft(ankle.getWorldPosition(point).x, "clear the fixed tag pocket")
                  .toBeGreaterThan(0);
            }
            const label = [style, hook, onBag].join(" ");
            expect.soft(inside, label + " toe inside base").toBeLessThan(0.002);
            expect.soft(support, label + " sole height").toBeLessThan(0.006);
          }
        }
      }
    } finally {
      actor.dispose();
      factory.dispose();
    }
  },
);

it("brings the headfirst runner's knee around the hip without inverting the thigh or twisting the ankle", async () => {
  vi.spyOn(GLTFLoader.prototype, "loadAsync").mockResolvedValue(await loadExport());
  const factory = await loadCharacterFactory();
  const actor = factory.createCharacter({
    role: "runner",
    id: "p_fix_home_7",
    name: "Alvarez",
    handedness: "R",
    number: 38,
    color: "#771166",
  });
  const joint = (part: string) => actor.group.getObjectByName("left" + part)!;
  const rest = new Quaternion();
  const forearm = new Line3();
  const distance = (part: string) => {
    joint("Forearm").getWorldPosition(forearm.start);
    joint("Hand").getWorldPosition(forearm.end);
    const point = joint(part).getWorldPosition(new Vector3());
    return forearm.closestPointToPoint(point, true, new Vector3()).distanceTo(point);
  };
  const hand = (side: string) =>
    lowest(
      actor.group,
      "Skin",
      (name) => name.startsWith(side + "Finger") || name === side + "Hand",
    );
  const palm = hand("left"),
    brace = hand("right");
  const kneePad = lowest(
    actor.group,
    "Uniform",
    (name, y) => name.startsWith("right") && y > 0.3 && y < 0.65,
  );
  const shoe = lowest(actor.group, "Footwear", (name) => name.startsWith("left"));
  let previous: Vector3 | undefined;
  try {
    for (let i = 800; i <= 930; i += 5) {
      actor.setAnimation("slide", i / 1000, {
        slide: { style: "headfirst", stride: 0.83, onBag: true },
      });
      actor.group.updateMatrixWorld(true);
      if (i >= 820 && i <= 900) {
        expect(Math.abs(kneePad() - INFIELD_HEIGHT), "knee at " + i).toBeLessThan(0.01);
        expect(Math.abs(brace() - INFIELD_HEIGHT), "brace at " + i).toBeLessThan(0.005);
        expect(Math.abs(palm() - BAG_TOP), "palm at " + i).toBeLessThan(0.005);
      }
      if (i >= 900) expect(Math.abs(shoe() - BAG_TOP), "transfer at " + i).toBeLessThan(0.002);
      const knee = joint("Shin").getWorldPosition(new Vector3());
      expect(distance("Foot"), "ankle to forearm at " + i).toBeGreaterThan(0.1);
      if (previous) expect(knee.distanceTo(previous), "step at " + i).toBeLessThan(0.18);
      expect(joint("Thigh").quaternion.angleTo(rest), "fold at " + i).toBeLessThan(2.23);
      expect(joint("Foot").quaternion.angleTo(rest), "ankle at " + i).toBeLessThan(1.2);
      previous = knee;
    }
    for (const p of [0.912, 0.922, 0.934, 0.944]) {
      actor.setAnimation("slide", p, {
        slide: { style: "headfirst", stride: 0.83, onBag: false },
      });
      expect(distance("Shin"), "knee to forearm at " + p).toBeGreaterThan(0.1);
    }
  } finally {
    actor.dispose();
    factory.dispose();
  }
});
