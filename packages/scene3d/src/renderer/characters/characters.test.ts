import type { JerseyStripes } from "@blipit/league";
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import {
  type Bone,
  type Mesh,
  type MeshStandardMaterial,
  Quaternion,
  ShaderLib,
  type SkinnedMesh,
  Texture,
  TextureLoader,
  Vector3,
} from "three";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import type { Physique } from "../../motion/physique";
import rest from "../../motion/skeletonRest.json";
import { BONES, type SolvedPose } from "../../motion/types";
import type { CharacterLibrary, CharacterSpec } from "../types";
import { loadCharacterLibrary } from ".";
import { alongArm, assemble, DECAL_RECTS, decalAt } from "./assemble";
import { type CharacterAssets, type Level, loadCharacterAssets, type PartGeometry } from "./assets";
import { Casting } from "./casting";
import { chooseLevel } from "./character";
import { createDecals, DECAL_TILES, decalInks } from "./decals";
import { EXPRESSIONS } from "./expression";
import {
  ballplayerOffsets,
  bellyOffsets,
  frameOf,
  girthOf,
  girthOffsets,
  waistOf,
  waistOffsets,
} from "./frame";
import { settleHead } from "./head";
import { createIdentity } from "./identity";
import { contrasting, createOutfit, letterColor, trimmingOf } from "./outfit";
import people from "./people.json";
import { CharacterRig, MIRRORED_BONES, RIG_BONES } from "./rig";
import { applyShapes } from "./shape";

const FOLDER = path.resolve("public/broadcast/characters");
const LEVELS: Level[] = ["near", "mid", "far"];

const player: CharacterSpec = {
  id: "player-1",
  kind: "player",
  look: { primary: "#14305e", secondary: "#c8102e", home: true, abbreviation: "HAW" },
  jerseyName: "Rivera",
  jerseyNumber: "27",
  head: "cap",
  glove: "none",
  throws: "R",
  catcherGear: false,
};
const catcher: CharacterSpec = { ...player, head: "mask", glove: "mitt", catcherGear: true };

const CAP_TILE = Object.keys(DECAL_TILES).indexOf("cap");

const pose = (turns: Partial<Record<string, Quaternion>> = {}): SolvedPose =>
  ({
    pelvisPosition: rest.bones.pelvis.position,
    rotations: Object.fromEntries(
      BONES.map((name) => [name, (turns[name] ?? new Quaternion()).toArray()]),
    ),
  }) as unknown as SolvedPose;

const visible = (library: CharacterLibrary, spec: CharacterSpec, metres = 1) => {
  const character = library.create(spec);
  character.setDistance(metres);
  const meshes: SkinnedMesh[] = [];
  character.object.traverse((o) => {
    if ((o as SkinnedMesh).isSkinnedMesh && o.visible) meshes.push(o as SkinnedMesh);
  });
  return { character, meshes };
};
const triangles = (meshes: SkinnedMesh[]) =>
  meshes.reduce((n, m) => n + m.geometry.index!.count / 3, 0);

const serveFiles = () => {
  vi.stubGlobal("fetch", async (url: string) => {
    const bytes = readFileSync(path.join(FOLDER, url.split("/broadcast/characters/")[1]));
    return { ok: true, arrayBuffer: async () => new Uint8Array(bytes).buffer };
  });
  vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(async () => {
    const image = Object.assign(new Image(), { width: 1024, height: 1024 });
    return new Texture(image);
  });
};

let assets: CharacterAssets;
let library: CharacterLibrary;
beforeAll(async () => {
  serveFiles();
  assets = await loadCharacterAssets({ quality: "high", baseUrl: "/" });
  library = await loadCharacterLibrary({ quality: "high", baseUrl: "/" });
});
afterAll(() => {
  library.dispose();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("shipped models", () => {
  it.each(people)("have a model and both pictures of $face", ({ face }) => {
    const { size } = statSync(path.join(FOLDER, "faces", `${face}.glb`));
    expect(size).toBeGreaterThan(40 * 1024);
    for (const [name, side] of [
      [face, 1024],
      [`${face}-normal`, 512],
    ] as const) {
      const picture = readFileSync(path.join(FOLDER, "faces", `${name}.webp`));
      expect(picture.toString("latin1", 0, 16)).toMatch(/^RIFF.{4}WEBPVP8 $/s);
      // Width and height of a lossy WebP.
      expect([picture.readUInt16LE(26), picture.readUInt16LE(28)]).toEqual([side, side]);
    }
  });

  it("have no pictures of anybody who is not listed", () => {
    const shipped = readdirSync(path.join(FOLDER, "faces")).map((file) => file.split(".")[0]);
    const listed = people.flatMap(({ face }) => [face, `${face}-normal`]);
    expect([...new Set(shipped)].sort()).toEqual(listed.sort());
  });

  it("stay small, face by face", () => {
    for (const { face } of people) {
      const files = [`${face}.glb`, `${face}.webp`, `${face}-normal.webp`];
      const bytes = files.reduce((n, f) => n + statSync(path.join(FOLDER, "faces", f)).size, 0);
      expect(bytes, face).toBeLessThan(190 * 1024);
    }
  });

  it("stay within the download budget", () => {
    const files = readdirSync(FOLDER, { recursive: true, encoding: "utf8" });
    const total = files.reduce((n, f) => n + statSync(path.join(FOLDER, f)).size, 0);
    expect(total).toBeLessThan(7.5 * 1024 * 1024);
  });

  it("hold the same parts at every level, bound to real bones with whole weights", () => {
    const names = [...assets.levels.get("near")!.keys()].sort();
    for (const level of LEVELS) {
      const parts = assets.levels.get(level)!;
      expect([...parts.keys()].sort()).toEqual(names);
      for (const [name, part] of parts) {
        expect(part.index.length, `${name} ${level}`).toBeGreaterThan(0);
        expect(Math.max(...part.skinIndex)).toBeLessThan(RIG_BONES.length);
        for (let i = 0; i < part.count; i++) {
          const sum = part.skinWeight.subarray(i * 4, i * 4 + 4).reduce((a, b) => a + b, 0);
          expect(Math.abs(sum - 1)).toBeLessThan(0.02);
        }
      }
    }
  });

  it("bend every joint of every finger", () => {
    const hand = assets.levels.get("near")!.get("hand")!;
    const used = new Set([...hand.skinIndex].filter((_, i) => hand.skinWeight[i] > 0.3));
    for (const finger of ["thumb", "index", "middle", "ring", "pinky"]) {
      for (const joint of [1, 2, 3]) {
        const name = `${finger}_${joint}_l`;
        expect(used.has(RIG_BONES.indexOf(name)), name).toBe(true);
      }
    }
  });

  it("give at least 26 players and 4 veterans a face of their own at every level", () => {
    expect(people.filter((p) => !p.veteran).length).toBeGreaterThanOrEqual(26);
    expect(people.filter((p) => p.veteran).length).toBeGreaterThanOrEqual(4);
    for (const { face } of people) {
      const { heads } = assets.faces.get(face)!;
      expect([...heads.keys()].sort(), face).toEqual([...LEVELS].sort());
      for (const head of heads.values()) expect(head.index.length).toBeGreaterThan(0);
    }
  });
});

describe("identity", () => {
  const many = Array.from({ length: 200 }, (_, i) =>
    createIdentity({ id: `p${i}`, kind: "player" }),
  );

  it("never changes for one person and varies across a league", () => {
    expect(createIdentity(player)).toEqual(createIdentity({ ...player }));
    expect(new Set(many.map((m) => JSON.stringify(m))).size).toBeGreaterThan(190);
    expect(new Set(many.map((m) => m.skin)).size).toBeGreaterThanOrEqual(6);
    expect(new Set(many.map((m) => m.face)).size).toBeGreaterThanOrEqual(18);
  });

  it("gives umpires and coaches older faces than players", () => {
    const veterans = new Set(people.filter((p) => p.veteran).map((p) => p.face));
    expect(many.some((m) => veterans.has(m.face))).toBe(false);
    for (let i = 0; i < 20; i++) {
      expect(veterans.has(createIdentity({ id: `u${i}`, kind: "umpire" }).face)).toBe(true);
    }
  });

  it("takes size and build from the spec", () => {
    const physique = { height: 1.08, heavy: 0.4, lean: 0, power: 0.3 };
    const { scale, shapes, face } = createIdentity({ ...player, physique });
    expect(scale).toBe(1.08);
    expect(shapes).toEqual({ heavy: 0.4, lean: 0, power: 0.3 });
    expect(face).toBe(createIdentity(player).face);
  });

  it("does not touch Math.random", () => {
    const random = vi.spyOn(Math, "random");
    createIdentity(player);
    expect(random).not.toHaveBeenCalled();
    random.mockRestore();
  });
});

describe("outfit", () => {
  const wearing = (spec: CharacterSpec) =>
    createOutfit(spec, createIdentity(spec)).kit.map((p) => p.part);

  it("dresses each role", () => {
    expect(wearing(player)).toContain("cap");
    expect(wearing({ ...player, head: "helmet" })).toContain("helmet");
    expect(wearing(catcher)).toEqual(
      expect.arrayContaining(["catcher_helmet", "mask", "mitt", "chest_protector", "shin_guard"]),
    );
  });

  it("puts the glove on the hand that does not throw, and hides that hand", () => {
    for (const throws of ["L", "R"] as const) {
      const spec: CharacterSpec = { ...player, glove: "field", throws };
      const { kit, skin } = createOutfit(spec, createIdentity(spec));
      const right = throws === "L";
      expect(!!kit.find((p) => p.part === "glove")!.mirrored).toBe(right);
      const hands = skin.filter((p) => p.part === "hand");
      expect(hands.map((p) => !!p.mirrored)).toEqual([!right]);
    }
  });

  it("covers the ear that is asked for, whichever hand throws, with the letter the right way", () => {
    for (const throws of ["L", "R"] as const)
      for (const earFlap of ["l", "r"] as const) {
        const spec: CharacterSpec = { ...player, head: "helmet", throws, earFlap };
        const outfit = createOutfit(spec, createIdentity(spec));
        const pieces = outfit.kit.filter((p) => p.part === "helmet");
        const { position, decal } = assemble(
          assets.levels.get("near")!,
          pieces,
          outfit,
          {},
          true,
        ).attributes;
        const lowest = { l: Infinity, r: Infinity };
        // The letter is laid on by how far left or right of the middle a spot is.
        const letter: [x: number, u: number][] = [];
        for (let i = 0; i < position.count; i++) {
          const side = position.getX(i) > 0 ? "l" : "r";
          lowest[side] = Math.min(lowest[side], position.getY(i));
          const [u, v] = [decal.getX(i), decal.getY(i)];
          if (decal.getZ(i) === CAP_TILE && Math.max(Math.abs(u), Math.abs(v)) < 0.5)
            letter.push([position.getX(i), u]);
        }
        expect(lowest[earFlap]).toBeLessThan(lowest[earFlap === "l" ? "r" : "l"] - 0.02);
        letter.sort(([a], [b]) => a - b);
        expect(letter.length).toBeGreaterThan(5);
        // The wearer's right is where a reader starts.
        expect(letter[0][1]).toBeLessThan(letter[letter.length - 1][1]);
      }
  });

  it("colors home, road and umpire uniforms from the spec", () => {
    const base = (spec: CharacterSpec) => createOutfit(spec, createIdentity(spec)).paints;
    const road = base({ ...player, look: { ...player.look!, home: false } });
    expect(base(player).cap.base).toBe(0x14305e);
    expect(base(player).jersey.base).not.toBe(road.jersey.base);
    const umpire: CharacterSpec = { ...player, kind: "umpire", look: null };
    expect(base(umpire).jersey.base).toBe(0x1c2230);
    expect(createOutfit(umpire, createIdentity(umpire)).trimming).toEqual([0, 1, 0]);
  });

  it("falls back when a color cannot be read or would not stand out", () => {
    const spec = { ...player, look: { ...player.look!, primary: "teal" } };
    expect(createOutfit(spec, createIdentity(spec)).paints.cap.base).toBe(0x1f3a68);
    expect(contrasting(0xffffff, 0xfefefe)).not.toBe(0xfefefe);
    expect(contrasting(0xffffff, 0x14305e)).toBe(0x14305e);
    const gray = 0x9ea2a7;
    expect(letterColor(gray, 0xffffff, 0x14305e), "pale club on road gray").toBe(0x14305e);
    expect(letterColor(0xffffff, 0xc8102e, 0x14305e), "keeps its first color").toBe(0xc8102e);
    expect(letterColor(gray, 0xa0a0a0, 0xb0b0b0), "two grays").toBe(0x17181b);
  });
});

describe("dirt", () => {
  it("reaches the cloth, and leaves the bat clean", async () => {
    serveFiles();
    const library = await loadCharacterLibrary({
      quality: "high",
      baseUrl: "/",
      rosters: [],
      signal: new AbortController().signal,
    });
    const { character, meshes } = visible(library, { ...player, head: "helmet" });
    character.setBat([0, 1, 0], null as never);
    character.setDirt?.({ worn: 0.2, hip: 0.7, chest: 0.1 });
    const uniforms: Record<string, { value: unknown }> = {};
    const shader = { uniforms, vertexShader: "", fragmentShader: "" };
    const kit = meshes.map((m) => m.material as MeshStandardMaterial);
    kit.forEach((material) => material.onBeforeCompile(shader as never, null as never));
    expect(uniforms.dirt.value).toEqual(new Vector3(0.2, 0.7, 0.1));
    const bats: Mesh[] = [];
    character.object.traverse((o) => {
      if ((o as Mesh).isMesh && !(o as SkinnedMesh).isSkinnedMesh) bats.push(o as Mesh);
    });
    expect(bats).toHaveLength(1);
    const { rest: heights } = bats[0].geometry.attributes;
    for (let i = 0; i < heights.count; i++) expect(heights.getY(i)).toBeGreaterThan(1.5);
    library.dispose();
  });
});

describe("club styles", () => {
  const clubs = Array.from({ length: 60 }, (_, i) => ({
    ...player.look!,
    primary: `#${(i * 40503 + 4096).toString(16).padStart(6, "0")}`,
  }));

  it("gives every club one style, with pinstripes only at home", () => {
    const home = clubs.map((look) => trimmingOf(look));
    expect(home).toEqual(clubs.map((look) => trimmingOf({ ...look })));
    expect(new Set(home.map(String)).size, "styles in use").toBe(4);
    clubs.forEach((look, i) => {
      const road = trimmingOf({ ...look, home: false });
      expect(road[2]).toBe(0);
      if (!home[i][2]) expect(road).toEqual(home[i]);
    });
  });

  it("wears the stripes its user picked, and none if they want none", () => {
    const wearing = (stripes: JerseyStripes, home = true) =>
      trimmingOf({
        ...player.look!,
        home,
        logo: { id: "ct_a", name: "Hawks", jersey: { stripes } },
      });
    expect(wearing("front")).toEqual([1, 0, 0]);
    expect(wearing("frontAndSleeves")).toEqual([1, 1, 0]);
    expect(wearing("pinstripes")).toEqual([0, 0, 1]);
    expect(wearing("pinstripes", false)).toEqual(wearing("sleeves"));
    expect(wearing("none")).toEqual([0, 0, 0]);
  });

  it("borders letters in a color that stands out from the letter's jersey", () => {
    for (const look of clubs) {
      const outfit = createOutfit({ ...player, look }, createIdentity(player));
      const [border, ink] = decalInks(outfit).map((c) => c.getHex());
      expect(ink).toBe(outfit.paints.jersey.trim);
      expect(border).not.toBe(ink);
    }
  });
});

describe("lettering", () => {
  it("writes other alphabets in capitals too", () => {
    const written: string[] = [];
    const g = new Proxy({} as Record<string, unknown>, {
      get: (own, name: string) =>
        own[name] ?? ((text: string) => void (name === "fillText" && written.push(text))),
    });
    const getContext = vi
      .spyOn(HTMLCanvasElement.prototype, "getContext")
      .mockReturnValue(g as unknown as null);
    createDecals({ ...player, jerseyName: "Иванов" }, 256);
    getContext.mockRestore();
    expect(written).toEqual(["ИВАНОВ"]);
  });

  const read = (name: "back" | "chest", u: number) => {
    const [x, , w] = DECAL_RECTS[Object.keys(DECAL_TILES).indexOf(name)];
    return x + (u + 0.5) * w;
  };

  it("reads left to right from the front and from behind", () => {
    // The figure's left is +x: on the viewer's right from the front, on their left from behind.
    const [left] = decalAt("jersey", 0.1, 1.32, 0.1);
    const [right] = decalAt("jersey", -0.1, 1.32, 0.1);
    expect(read("chest", left)).toBeGreaterThan(read("chest", right));
    expect(read("back", left)).toBeLessThan(read("back", right));
  });

  it("never sweeps across a sleeve where front meets back", () => {
    for (const x of [-0.35, 0.35]) {
      const front = decalAt("jersey", x, 1.4, 0.001)[0];
      const back = decalAt("jersey", x, 1.4, -0.001)[0];
      expect(Math.sign(front)).toBe(Math.sign(back));
      expect(Math.min(Math.abs(front), Math.abs(back))).toBeGreaterThan(0.5);
    }
  });

  it("leaves everything else blank", () => {
    expect(Math.abs(decalAt("pants", 0, 1, 0)[0])).toBeGreaterThan(0.5);
    expect(decalAt("cap", 0, 1.8, -0.05)[1]).toBeGreaterThan(0.5);
    expect(decalAt("cap", 0, 1.806, 0.15).slice(0, 2)).toEqual([0, 0]);
  });
});

describe("sleeves", () => {
  it("measures along the arm and ignores the flank below it", () => {
    const [shoulder, elbow] = [rest.bones.upperarm_l.position, rest.bones.lowerarm_l.position];
    expect(alongArm(elbow[0], elbow[1], elbow[2])).toBeCloseTo(1, 5);
    const middle = shoulder.map((s, k) => (s + elbow[k]) / 2);
    expect(alongArm(middle[0], middle[1], middle[2])).toBeCloseTo(0.5, 5);
    expect(alongArm(-middle[0], middle[1], middle[2])).toBeCloseTo(0.5, 5);
    expect(alongArm(0, 1.3, 0.1)).toBe(-1);
    expect(alongArm(0.19, 1.1, 0.02)).toBe(-1);
  });
});

describe("rig", () => {
  const X = new Vector3(1, 0, 0);

  it("pairs left and right bones", () => {
    MIRRORED_BONES.forEach((other, i) => expect(MIRRORED_BONES[other]).toBe(i));
    expect(RIG_BONES[MIRRORED_BONES[RIG_BONES.indexOf("hand_l")]]).toBe("hand_r");
  });

  it("bends knees at half angle and closes the fingers as far as the pose asks", () => {
    const rig = new CharacterRig();
    const bend = new Quaternion().setFromAxisAngle(X, 1.6);
    rig.apply(pose({ calf_l: bend, fingers_l: bend }));
    const angle = (name: string) =>
      2 * Math.acos(Math.min(1, Math.abs(rig.bone(name).quaternion.w)));
    expect(angle("knee_l")).toBeCloseTo(0.8, 4);
    expect(angle("knee_r")).toBeCloseTo(0, 4);
    expect(angle("index_2_l")).toBeGreaterThan(0.5);
    expect(angle("index_2_r")).toBeCloseTo(0, 4);
    expect(() => rig.bone("tail")).toThrow(/tail/);
    rig.dispose();
  });

  it("leaves a limb's own roll out of the hip helper", () => {
    const rig = new CharacterRig();
    const a = rest.bones.thigh_l.position;
    const b = rest.bones.calf_l.position;
    const axis = new Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).normalize();
    rig.apply(pose({ thigh_l: new Quaternion().setFromAxisAngle(axis, 0.7) }));
    expect(Math.abs(rig.bone("hip_l").quaternion.w)).toBeCloseTo(1, 5);
    rig.dispose();
  });
});

describe("shapes", () => {
  it("never writes to the stored part, which everyone shares", () => {
    const jersey = assets.levels.get("far")!.get("jersey")!;
    const stored = jersey.position.slice();
    expect(applyShapes(jersey, { heavy: 1 }).position).not.toBe(jersey.position);
    expect(jersey.position).toEqual(stored);
  });

  it("moves vertices by the blended amount and keeps unit normals", () => {
    const jersey = assets.levels.get("mid")!.get("jersey") as PartGeometry;
    const { position, normal } = applyShapes(jersey, { heavy: 0.5 });
    const offsets = jersey.shapes.get("heavy")!;
    const frame =
      ballplayerOffsets(jersey)[3] * frameOf({ heavy: 0.5 }) +
      waistOffsets(jersey)[3] * waistOf({ heavy: 0.5 }) +
      girthOffsets(jersey)[3] * girthOf({ heavy: 0.5 }) +
      bellyOffsets(jersey)[3] * 0.5;
    expect(position[3]).toBeCloseTo(jersey.position[3] + offsets[3] * 0.5 + frame, 5);
    expect(position).not.toEqual(jersey.position);
    for (let i = 0; i < normal.length; i += 3) {
      expect(Math.hypot(normal[i], normal[i + 1], normal[i + 2])).toBeCloseTo(1, 3);
    }
  });
});

describe("levels of detail", () => {
  it("coarsens with distance and holds near a boundary", () => {
    expect(chooseLevel(5, null, "high")).toBe("near");
    expect(chooseLevel(20, "near", "high")).toBe("mid");
    expect(chooseLevel(80, "mid", "high")).toBe("far");
    expect(chooseLevel(10.5, "near", "high")).toBe("near");
    expect(chooseLevel(10.5, "mid", "high")).toBe("mid");
    // Phones get moving faces too, in the tightest shots only.
    expect(chooseLevel(3, null, "low")).toBe("near");
    expect(chooseLevel(6, null, "low")).toBe("mid");
  });

  it("spends about 13k, 5k and 2k triangles", () => {
    const near = triangles(visible(library, player, 1).meshes);
    const mid = triangles(visible(library, player, 25).meshes);
    const far = triangles(visible(library, player, 90).meshes);
    expect(near).toBeGreaterThan(8000);
    expect(near).toBeLessThan(14000);
    expect(mid).toBeLessThan(5000);
    expect(far).toBeLessThan(1700);
    expect(triangles(visible(library, catcher, 1).meshes)).toBeLessThan(17000);
    expect(triangles(visible(library, catcher, 90).meshes)).toBeLessThan(2600);
  });
});

describe("character", () => {
  const boneAt = (root: { getObjectByName(name: string): unknown }, name: string) =>
    root.getObjectByName(name) as Bone;

  it("draws with two meshes at a time and swaps them by distance", () => {
    const { character, meshes } = visible(library, player, 1);
    expect(meshes).toHaveLength(2);
    character.setDistance(90);
    expect(meshes.every((m) => !m.visible)).toBe(true);
    character.setDistance(1);
    expect(meshes.every((m) => m.visible)).toBe(true);
  });

  it("applies a pose to the contract's bones", () => {
    const character = library.create(player);
    const turn = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), 0.4);
    character.applyPose(pose({ head: turn }));
    expect(boneAt(character.object, "head").quaternion.angleTo(turn)).toBeCloseTo(0, 5);
  });

  it("is still drawn after sliding metres away from its origin", () => {
    const character = library.create(player);
    character.applyPose({ ...pose(), pelvisPosition: [0, 0.2, 3.6] });
    character.object.traverse((o) => {
      const sphere = (o as SkinnedMesh).boundingSphere;
      if (sphere) expect(sphere.containsPoint(new Vector3(0, 0.3, 4.4))).toBe(true);
    });
    character.dispose();
  });

  it.each([
    ["a cap", player],
    ["a helmet", { ...player, head: "helmet" as const }],
    ["a mask", catcher],
  ])("settles the head and %s together, at every distance", (_, spec) => {
    for (const metres of [1, 25, 90]) {
      const { character, meshes } = visible(library, spec, metres);
      for (const { geometry } of meshes) {
        const { position, rest: before } = geometry.attributes;
        let [off, count] = [0, 0];
        for (let i = 0; i < position.count; i++) {
          if (before.getY(i) < 1.62) continue;
          const at = new Float32Array([before.getX(i), before.getY(i), before.getZ(i)]);
          off += position.getY(i) - settleHead(at)[1];
          count++;
        }
        expect(count).toBeGreaterThan(0);
        expect(Math.abs(off / count), `${metres} m`).toBeLessThan(0.005);
      }
      character.dispose();
    }
  });

  it("moves the face up close, and only there", () => {
    const { character, meshes } = visible(library, player);
    const face = meshes.find((m) => m.geometry.morphAttributes.position)!;
    expect(face.geometry.morphAttributes.position).toHaveLength(EXPRESSIONS.length);
    character.applyPose(pose());
    const { position } = character.object;
    const shout = { mood: "shouting", intensity: 1, time: 1 } as const;
    character.setFace!({ ...shout, lookAt: [position.x + 3, 1.7, position.z + 3] });
    const value = (name: (typeof EXPRESSIONS)[number]) =>
      face.morphTargetInfluences![EXPRESSIONS.indexOf(name)];
    expect(value("smile")).toBeGreaterThan(0.8);
    expect(value("look_left")).toBeGreaterThan(0.8);
    character.dispose();

    const distant = visible(library, player, 20);
    for (const mesh of distant.meshes) expect(mesh.geometry.morphAttributes.position).toBeFalsy();
    expect(() => distant.character.setFace!({ ...shout, lookAt: null })).not.toThrow();
    distant.character.dispose();
  });

  it("points the bat where the pose says, whatever the hand is doing", () => {
    const character = library.create({ ...player, head: "helmet" });
    const turn = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), 1.1);
    character.applyPose(pose({ lowerarm_l: turn, spine_02: turn }));
    const direction = new Vector3(0.3, 0.8, -0.5).normalize();
    character.setBat([direction.x, direction.y, direction.z]);
    character.object.updateMatrixWorld(true);
    const bat = boneAt(character.object, "hand_l").children.find((c) => "isMesh" in c)!;
    const aim = new Vector3(0, 1, 0).applyQuaternion(bat.getWorldQuaternion(new Quaternion()));
    expect(aim.distanceTo(direction)).toBeLessThan(1e-4);
    character.setBat(null);
    expect(bat.visible).toBe(false);
  });

  it("lays a hanging bat against the thigh instead of into it, on any build", () => {
    const sink = (shapes: Partial<Physique>) => {
      const physique = { height: 1, heavy: 0, lean: 0, power: 0, ...shapes };
      const character = library.create({ ...player, physique });
      character.applyPose(pose());
      // Down the side of the leg from a hand on the hip.
      const root = character.object;
      const hand = boneAt(root, "hand_l");
      root.updateMatrixWorld(true);
      const knee = boneAt(root, "calf_l").getWorldPosition(new Vector3());
      const from = hand.getWorldPosition(new Vector3());
      const straight = knee.sub(from).normalize();
      character.setBat([straight.x, straight.y, straight.z], "l");
      root.updateMatrixWorld(true);
      const bat = hand.children.find((c) => "isMesh" in c)!;
      const aim = new Vector3(0, 1, 0).applyQuaternion(bat.getWorldQuaternion(new Quaternion()));
      character.dispose();
      return aim.angleTo(straight);
    };
    for (const build of [{}, { heavy: 0.4, power: 0.6 }, { heavy: 0.8, power: 0.6 }]) {
      expect(sink(build)).toBeGreaterThan(0.05);
      expect(sink(build)).toBeLessThan(0.51);
    }
    // A thicker leg pushes it further, so the leg measured is this hitter's own.
    expect(sink({ heavy: 0.8, power: 0.6 })).toBeGreaterThan(sink({}) + 0.005);
  });

  it("puts the bat in the hand that is asked for, whichever hand the player throws with", () => {
    const character = library.create({ ...player, throws: "R" });
    character.applyPose(pose());
    for (const hand of ["r", "l"] as const) {
      character.setBat([0, 1, 0], hand);
      const held = boneAt(character.object, `hand_${hand}`).children.some((c) => "isMesh" in c);
      expect(held).toBe(true);
    }
    character.dispose();
  });

  it("frees its geometry once and leaves the scene", () => {
    const { character, meshes } = visible(library, player);
    const freed = vi.fn();
    meshes.forEach((m) => m.geometry.addEventListener("dispose", freed));
    character.dispose();
    character.dispose();
    expect(freed).toHaveBeenCalledTimes(2);
  });
});

describe("loading", () => {
  afterEach(serveFiles);

  it("brings the close-up models, whose faces move, to phones too and reports progress", async () => {
    const seen: number[] = [];
    const low = await loadCharacterAssets({
      quality: "low",
      baseUrl: "/app/",
      onProgress: (f) => seen.push(f),
    });
    expect([...low.levels.keys()]).toEqual(["near", "mid", "far"]);
    expect(seen.at(-1)).toBe(1);
  });

  it("fetches this game's faces first, the bench later, and finds stand-ins meanwhile", async () => {
    const fetched = vi.spyOn(globalThis, "fetch");
    const everyone = Array.from({ length: 14 }, (_, i) => `Harbor:p${i}`);
    const onProgress = vi.fn();
    const some = await loadCharacterLibrary({
      quality: "high",
      baseUrl: "/",
      onProgress,
      rosters: [{ everyone, playing: everyone.slice(0, 2) }],
    });
    const faces = () =>
      new Set(fetched.mock.calls.map(([url]) => String(url)).filter((url) => /faces/.test(url)));
    expect(faces().size).toBeLessThanOrEqual(8);
    expect(onProgress).toHaveBeenLastCalledWith(1);
    onProgress.mockClear();
    expect(() => some.create({ ...player, id: everyone[13] }).dispose()).not.toThrow();
    await vi.waitFor(() => expect(faces().size).toBe(14 + 5));
    // The loading screen would come back over a running game.
    expect(onProgress).not.toHaveBeenCalled();
    some.dispose();
    fetched.mockRestore();
  });

  it("fetches only the faces asked for when there is no game", async () => {
    const fetched = vi.spyOn(globalThis, "fetch");
    const { face } = createIdentity(player);
    const some = await loadCharacterLibrary({ quality: "medium", baseUrl: "/", faces: [face] });
    const faces = fetched.mock.calls.map(([url]) => String(url)).filter((u) => /faces/.test(u));
    expect(faces.length).toBeGreaterThan(0);
    expect(faces.every((url) => url.includes(`/${face}`))).toBe(true);
    expect(some.create(player).outdated).toBeUndefined();
    some.dispose();
    fetched.mockRestore();
  });

  it("keeps a player's facial hair on a borrowed photographed-beard face", async () => {
    const some = await loadCharacterLibrary({
      quality: "high",
      baseUrl: "/",
      faces: ["sports-male-01"],
    });
    const casting = new Casting();
    const id = Array.from({ length: 100 }, (_, i) => `borrow-${i}`).find((name) =>
      casting.lookOf({ id: name, kind: "player" }).beard.some((amount) => amount > 0),
    )!;
    const look = casting.lookOf({ id, kind: "player" });
    expect(look.face).not.toBe("sports-male-01");
    const { character, meshes } = visible(some, { ...player, id, passing: true });
    const shader = { ...ShaderLib.physical, uniforms: {} as Record<string, { value: unknown }> };
    (meshes[1].material as MeshStandardMaterial).onBeforeCompile(shader as never, null as never);
    expect((shader.uniforms.beard.value as Vector3).toArray()).toEqual(look.beard);
    character.dispose();
    some.dispose();
  });

  it("gives people who came in too early their own face once it is there", async () => {
    const everyone = Array.from({ length: 14 }, (_, i) => `Harbor:p${i}`);
    const some = await loadCharacterLibrary({
      quality: "high",
      baseUrl: "/",
      rosters: [{ everyone, playing: everyone.slice(0, 2) }],
    });
    const late = some.create({ ...player, id: everyone[13] });
    expect(late.outdated?.()).toBe(false);
    await vi.waitFor(() => expect(late.outdated?.()).toBe(true));
    expect(some.create({ ...player, id: everyone[13] }).outdated).toBeUndefined();
    some.dispose();
  });

  it("carries on when one face is missing, and fetches none of them twice", async () => {
    const serve = globalThis.fetch;
    const asked: string[] = [];
    let lost = "";
    vi.stubGlobal("fetch", async (url: string) => {
      const name = /faces\/(.+)\.glb/.exec(String(url))?.[1];
      if (name) asked.push(name);
      if (name) lost ||= name;
      return name === lost && name ? { ok: false, status: 404 } : serve(url);
    });
    const onProgress = vi.fn();
    const assets = await loadCharacterAssets({
      quality: "high",
      baseUrl: "/",
      faces: people.slice(0, 3).map(({ face }) => face),
      onProgress,
    });
    expect(onProgress).toHaveBeenLastCalledWith(1);
    expect(assets.faces.size).toBe(2);
    const more = people.slice(3, 6).map(({ face }) => face);
    await Promise.all([assets.fetchFaces(more), assets.fetchFaces(more)]);
    expect(assets.faces.size).toBe(5);
    expect(new Set(asked).size).toBe(asked.length);
  });

  it("halves the face textures on phones, and only there", async () => {
    const context = { drawImage: vi.fn() } as unknown as CanvasRenderingContext2D;
    const canvas = vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context);
    const widths = async (quality: "medium" | "high") => {
      const { faces, textures } = await loadCharacterAssets({ quality, baseUrl: "/" });
      const width = (t: Texture) => (t.image as { width: number }).width;
      return [width([...faces.values()][0].color), width(textures.kitMask)];
    };
    expect(await widths("medium")).toEqual([512, 1024]);
    expect(await widths("high")).toEqual([1024, 1024]);
    canvas.mockRestore();
  });

  it("reports a missing file", async () => {
    vi.stubGlobal("fetch", async () => ({ ok: false, status: 404 }));
    await expect(loadCharacterLibrary({ quality: "low", baseUrl: "/" })).rejects.toThrow(/404/);
  });
});
