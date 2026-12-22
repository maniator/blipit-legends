import REST from "@feat/broadcast/motion/skeletonRest.json";
import type { CharacterLibrary, CharacterSpec } from "@feat/broadcast/renderer/types";
import { existsSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import {
  type Matrix4,
  type MeshStandardMaterial,
  ShaderLib,
  type SkinnedMesh,
  Texture,
  TextureLoader,
  Vector3,
} from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { alongArm } from "./assemble";
import { loadCharacterLibrary } from "./index";
import { markAt, PLACEMENTS } from "./leagueMark";
import { RIG_BONES } from "./rig";

const FOLDER = path.resolve("public/broadcast/characters");
const [SLEEVE, CAP, HELMET, CATCHER] = [1, 2, 3, 4];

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
const away = { ...player.look!, home: false };
const umpire: CharacterSpec = { ...player, id: "ump", kind: "umpire", look: null };
const big = { height: 1.06, heavy: 0.6, lean: 0, power: 0.8 };
const slim = { height: 0.95, heavy: 0, lean: 0.8, power: 0 };

const EVERYBODY: [string, CharacterSpec, number][] = [
  ["home fielder", { ...player, glove: "field" }, CAP],
  ["away fielder", { ...player, look: away, glove: "field" }, CAP],
  ["left-handed pitcher", { ...player, glove: "field", throws: "L" }, CAP],
  ["big first baseman", { ...player, glove: "field", physique: big }, CAP],
  ["slim shortstop", { ...player, glove: "field", physique: slim }, CAP],
  ["batter, flap on the left ear", { ...player, head: "helmet" }, HELMET],
  [
    "batter, flap on the right ear",
    { ...player, look: away, head: "helmet", earFlap: "r" },
    HELMET,
  ],
  ["catcher", { ...player, head: "mask", glove: "mitt", catcherGear: true }, CATCHER],
  ["coach", { ...player, id: "coach", kind: "coach" }, CAP],
  ["field umpire", umpire, CAP],
  ["plate umpire", { ...umpire, head: "mask" }, CATCHER],
  // So that the ear flap counts, whichever way it comes to be chosen.
  ["helmeted coach", { ...player, id: "c1", kind: "coach", head: "helmet" }, HELMET],
];

let library: CharacterLibrary;
beforeAll(async () => {
  vi.stubGlobal("fetch", async (url: string) => {
    const bytes = readFileSync(path.join(FOLDER, url.split("/broadcast/characters/")[1]));
    return { ok: true, arrayBuffer: async () => new Uint8Array(bytes).buffer };
  });
  vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(async () => new Texture());
  library = await loadCharacterLibrary({ quality: "high", baseUrl: "/" });
});
afterAll(() => {
  library.dispose();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

interface Spot {
  mark: number;
  /** On the drawing, −0.5 … 0.5. */
  on: Vector3;
  rest: Vector3;
  /** As worn, in this person's own build. */
  worn: Vector3;
  /** Which way the cloth faces, as worn. */
  faces: Vector3;
  /** Share of its triangle, in square metres. */
  area: number;
  bone: string;
}

/** Metres between the places that are looked at. */
const FINE = 0.004;
/** Every place where the shader would draw some of a mark, found the way the shader does. */
const spotsOf = (spec: CharacterSpec, metres: number): Spot[] => {
  const character = library.create(spec);
  character.setDistance(metres);
  const spots: Spot[] = [];
  let frames: readonly Matrix4[] = [];
  character.object.traverse((o) => {
    const mesh = o as SkinnedMesh;
    if (!mesh.isSkinnedMesh || !mesh.visible) return;
    const { mark, rest, position, skinIndex, skinWeight, decal } = mesh.geometry.attributes;
    // Skin has a material of its own, which knows no marks.
    expect(!!mark).toBe(!!decal);
    if (!mark) return;
    const uniforms: Record<string, { value: unknown }> = {};
    const shader = { uniforms, vertexShader: "", fragmentShader: "" };
    (mesh.material as MeshStandardMaterial).onBeforeCompile(shader as never, null as never);
    frames = uniforms.markFrames.value as Matrix4[];
    const index = mesh.geometry.index!;
    for (let t = 0; t < index.count; t += 3) {
      const corners = [0, 1, 2].map((k) => index.getX(t + k));
      const worn = mark.getX(corners[0]);
      if (!worn || corners.some((c) => mark.getX(c) !== worn)) continue;
      const [ra, rb, rc] = corners.map((c) => new Vector3().fromBufferAttribute(rest, c));
      const [pa, pb, pc] = corners.map((c) => new Vector3().fromBufferAttribute(position, c));
      const faces = pb.clone().sub(pa).cross(pc.clone().sub(pa));
      const area = faces.length() / 2;
      faces.normalize();
      const joint = [0, 1, 2, 3].sort(
        (a, b) => skinWeight.getComponent(corners[0], b) - skinWeight.getComponent(corners[0], a),
      )[0];
      const reach = Math.max(ra.distanceTo(rb), rb.distanceTo(rc), rc.distanceTo(ra));
      const steps = Math.ceil(reach / FINE);
      const mix = (a: Vector3, b: Vector3, c: Vector3, u: number, v: number) =>
        a
          .clone()
          .multiplyScalar(1 - u - v)
          .addScaledVector(b, u)
          .addScaledVector(c, v);
      for (let i = 0; i <= steps; i++)
        for (let j = 0; j <= steps - i; j++) {
          const at = mix(ra, rb, rc, i / steps, j / steps);
          const on = at.clone().applyMatrix4(frames[worn - 1]);
          if (Math.abs(on.x) > 0.5 || Math.abs(on.y) > 0.5) continue;
          if (on.z < PLACEMENTS[worn - 1].depth) continue;
          spots.push({
            mark: worn,
            on,
            rest: at,
            worn: mix(pa, pb, pc, i / steps, j / steps),
            faces,
            area: area / (((steps + 1) * (steps + 2)) / 2),
            bone: RIG_BONES[skinIndex.getComponent(corners[0], joint)],
          });
        }
    }
  });
  character.dispose();
  return spots;
};

const TO_SHOULDER = new Vector3()
  .fromArray(REST.bones.upperarm_r.position)
  .sub(new Vector3().fromArray(REST.bones.lowerarm_r.position))
  .normalize();
/** Away from the body and up, for a patch as somebody would sew it on. */
const FACES = {
  sleeve: [new Vector3(0, 0, 1).cross(TO_SHOULDER).normalize(), TO_SHOULDER],
  hat: [new Vector3(0, 0, -1), new Vector3(0, 1, 0)],
} as const;

/** How much one tile's width and height measure on the person, and whether it reads the right way. */
const measured = (spots: Spot[], mark: number) => {
  // Not from the placement itself, or one that is upside down would agree with itself.
  const [out, up] = FACES[mark === SLEEVE ? "sleeve" : "hat"];
  // Someone who looks straight at it sees this direction to the right.
  const right = out.clone().negate().cross(up);
  const slope = (on: (s: Spot) => number, along: Vector3) => {
    const n = spots.length;
    const [mx, my] = [
      spots.reduce((sum, s) => sum + on(s), 0) / n,
      spots.reduce((sum, s) => sum + s.worn.dot(along), 0) / n,
    ];
    const over = spots.reduce((sum, s) => sum + (on(s) - mx) * (s.worn.dot(along) - my), 0);
    return over / spots.reduce((sum, s) => sum + (on(s) - mx) ** 2, 0);
  };
  return { width: slope((s) => s.on.x, right), height: slope((s) => s.on.y, up) };
};

/** Share of the disc that cloth lies under. */
const covered = (spots: Spot[], cells: number) => {
  const cell = (v: number) => Math.min(cells - 1, Math.floor((v + 0.5) * cells));
  const filled = new Set(spots.map(({ on }) => `${cell(on.x)},${cell(on.y)}`));
  let [of, have] = [0, 0];
  for (let x = 0; x < cells; x++)
    for (let y = 0; y < cells; y++) {
      if (Math.hypot((x + 0.5) / cells - 0.5, (y + 0.5) / cells - 0.5) > 0.45) continue;
      of++;
      if (filled.has(`${x},${y}`)) have++;
    }
  return have / of;
};

describe("the league's mark", () => {
  describe.each(EVERYBODY)("on: %s", (_, spec, hat) => {
    it.each([1, 25, 90])(
      "is on the right sleeve and the back of the head, seen from %i m",
      (far) => {
        const spots = spotsOf(spec, far);
        expect([...new Set(spots.map((s) => s.mark))].sort()).toEqual([SLEEVE, hat]);
        const scale = spec.physique?.height ?? 1;

        const sleeve = spots.filter((s) => s.mark === SLEEVE);
        for (const { rest, bone } of sleeve) {
          expect(rest.x, "the wearer's right").toBeLessThan(-0.22);
          const along = alongArm(rest.x, rest.y, rest.z);
          expect(along).toBeGreaterThan(0.15);
          expect(along, "clear of the cuff stripe").toBeLessThan(0.7);
          expect(bone).toMatch(/_r$/);
        }
        const back = spots.filter((s) => s.mark === hat);
        for (const { rest, bone } of back) {
          expect(rest.z, "behind").toBeLessThan(-0.035);
          expect(Math.abs(rest.x)).toBeLessThan(0.025);
          expect(rest.y).toBeGreaterThan(1.725);
          expect(bone).toBe("head");
        }
        for (const [mark, spread, [least, most]] of [
          // The simplest model has too few corners for an exact size.
          [SLEEVE, sleeve, far > 50 ? [0.06, 0.09] : [0.074, 0.087]],
          [hat, back, hat === CAP ? [0.029, 0.037] : [0.038, 0.05]],
        ] as const) {
          const { out } = PLACEMENTS[mark - 1];
          const sum = (of: Spot[]) => of.reduce((n, { area }) => n + area, 0);
          const turned = spread.filter((s) => s.faces.dot(out) < 0);
          // A slim arm has a wrinkle behind it; hats have nothing of the kind.
          expect(sum(turned) / sum(spread), "outside only").toBeLessThanOrEqual(
            mark === SLEEVE ? 0.03 : 0,
          );
          expect(covered(spread, far > 50 ? 3 : 5)).toBe(1);
          // Positive both ways, so neither mirrored nor upside down.
          const { width, height } = measured(spread, mark);
          for (const size of [width * scale, height * scale]) {
            expect(size).toBeGreaterThan(least);
            expect(size).toBeLessThan(most);
          }
        }
      },
    );
  });

  it("is on no other piece", () => {
    for (const part of ["pants", "collar", "undershirt", "chest_protector", "glove", "mask", "bat"])
      expect(markAt(part, "pad", -1), part).toBe(0);
    expect(markAt("cap", "bill", -1)).toBe(0);
    expect(markAt("helmet", "lining", -1)).toBe(0);
    expect(markAt("helmet", "helmet", 1), "inside of the shell").toBe(0);
  });

  it("shows the round patch on sleeves and the bare one on hats, the right way round", () => {
    const [sleeve, ...hats] = PLACEMENTS.map(({ at }) => at);
    expect(sleeve).toEqual([0, 0, 2 / 3, 1]);
    for (const at of hats) expect(at).toEqual([2 / 3, 0, 1 / 3, 0.5]);
    const drawn: string[] = [];
    library.create(player).object.traverse((o) => {
      const material = (o as SkinnedMesh).material as MeshStandardMaterial | undefined;
      const { vertexShader, fragmentShader } = ShaderLib.standard;
      const shader = { uniforms: {}, vertexShader, fragmentShader };
      material?.onBeforeCompile(shader as never, null as never);
      if ("leagueMark" in shader.uniforms) drawn.push(shader.fragmentShader);
    });
    expect(drawn.length).toBeGreaterThan(0);
    expect(drawn[0]).toContain("vec2( on.x + 0.5, 0.5 - on.y ) * area.zw");
    expect(drawn[0]).toContain("mix( diffuseColor.rgb, mark.rgb, mark.a )");
  });

  it("is one small file that everybody shares", () => {
    const file = path.join(FOLDER, "league-mark.webp");
    expect(existsSync(file)).toBe(true);
    expect(statSync(file).size).toBeLessThan(16 * 1024);
    const maps = [player, umpire].map((spec) => {
      const uniforms: Record<string, { value: unknown }> = {};
      library.create(spec).object.traverse((o) => {
        const material = (o as SkinnedMesh).material as MeshStandardMaterial | undefined;
        material?.onBeforeCompile(
          { uniforms, vertexShader: "", fragmentShader: "" } as never,
          null as never,
        );
      });
      return uniforms.leagueMark.value;
    });
    expect(maps[0]).toBeInstanceOf(Texture);
    expect(maps[0]).toBe(maps[1]);
  });
});
