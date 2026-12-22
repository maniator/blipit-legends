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
import { markAt, PLACEMENTS, TEAM_TILES } from "./leagueMark";
import { RIG_BONES } from "./rig";

// A file that ends while the real drawings load would leave the test runner waiting forever.
vi.mock("@feat/teamLogos/art", () => ({ drawMascot: () => "", drawCapLetter: () => "" }));

const FOLDER = path.resolve("public/broadcast/characters");
const [SLEEVE, CAP, HELMET, CATCHER] = [1, 2, 3, 4];
const TEAM_SLEEVE = 5;
/** Where the team's letter goes on the front of a hat. A catcher's mask is in the way. */
const FRONT_OF: Readonly<Record<number, number>> = { [CAP]: 6, [HELMET]: 7 };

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
      // Some triangles are only a point.
      const steps = Math.max(1, Math.ceil(reach / FINE));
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
const OTHER_ARM = new Vector3(-1, 1, 1);
/**
 * Away from the body and up, for a patch as somebody would sew it on. Not from the placement
 * itself, or one that is upside down would agree with itself.
 */
const FACES = {
  sleeve: [new Vector3(0, 0, 1).cross(TO_SHOULDER).normalize(), TO_SHOULDER],
  hat: [new Vector3(0, 0, -1), new Vector3(0, 1, 0)],
  teamSleeve: [
    new Vector3(0, 0, 1).cross(TO_SHOULDER).normalize().multiply(OTHER_ARM),
    TO_SHOULDER.clone().multiply(OTHER_ARM),
  ],
  hatFront: [new Vector3(0, 0, 1), new Vector3(0, 1, 0)],
} as const;

/** How much one tile's width and height measure on the person, and whether it reads the right way. */
const measured = (spots: Spot[], [out, up]: (typeof FACES)[keyof typeof FACES]) => {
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

describe("the marks on uniforms", () => {
  describe.each(EVERYBODY)("on: %s", (_, spec, hat) => {
    it.each([1, 25, 90])(
      "are the league's on the right and behind, and the team's on the left and in front, from %i m",
      (far) => {
        const spots = spotsOf(spec, far);
        const front = FRONT_OF[hat];
        expect([...new Set(spots.map((s) => s.mark))].sort()).toEqual(
          [SLEEVE, hat, TEAM_SLEEVE, front].filter(Boolean),
        );
        const scale = spec.physique?.height ?? 1;

        const sleeve = spots.filter((s) => s.mark === SLEEVE);
        const teamSleeve = spots.filter((s) => s.mark === TEAM_SLEEVE);
        for (const { rest, bone, mark } of [...sleeve, ...teamSleeve]) {
          const side = mark === SLEEVE ? -1 : 1;
          expect(rest.x * side, "the wearer's right, or left for the team").toBeGreaterThan(0.22);
          const along = alongArm(rest.x, rest.y, rest.z);
          expect(along).toBeGreaterThan(0.15);
          expect(along, "clear of the cuff stripe").toBeLessThan(0.7);
          expect(bone).toMatch(mark === SLEEVE ? /_r$/ : /_l$/);
        }
        const back = spots.filter((s) => s.mark === hat);
        for (const { rest, bone } of back) {
          expect(rest.z, "behind").toBeLessThan(-0.035);
          expect(Math.abs(rest.x)).toBeLessThan(0.025);
          expect(rest.y).toBeGreaterThan(1.725);
          expect(bone).toBe("head");
        }
        const inFront = spots.filter((s) => s.mark === front);
        for (const { rest, bone } of inFront) {
          expect(rest.z, "in front").toBeGreaterThan(0.08);
          expect(rest.y, "above the bill").toBeGreaterThan(1.76);
          expect(bone).toBe("head");
        }
        const team = front ? ([[front, inFront, "hatFront", [0.052, 0.072]]] as const) : [];
        for (const [mark, spread, place, [least, most]] of [
          ...team,
          [TEAM_SLEEVE, teamSleeve, "teamSleeve", far > 50 ? [0.065, 0.1] : [0.079, 0.095]],
          // The simplest model has too few corners for an exact size.
          [SLEEVE, sleeve, "sleeve", far > 50 ? [0.06, 0.09] : [0.074, 0.087]],
          [hat, back, "hat", hat === CAP ? [0.029, 0.037] : [0.038, 0.05]],
        ] as const) {
          const { out } = PLACEMENTS[mark - 1];
          const sum = (of: Spot[]) => of.reduce((n, { area }) => n + area, 0);
          const turned = spread.filter((s) => s.faces.dot(out) < 0);
          // A slim arm has a wrinkle behind it; hats have nothing of the kind. On the simplest model
          // one large triangle behind the left arm shows some, a pixel wide from where it is used.
          const wrinkles = place === "teamSleeve" && far > 50 ? 0.35 : 0.03;
          expect(sum(turned) / sum(spread), "outside only").toBeLessThanOrEqual(
            place.endsWith("leeve") ? wrinkles : 0,
          );
          // On the simplest model a corner of the team's larger patch can hang over a slim arm.
          expect(covered(spread, far > 50 ? 3 : 5)).toBeGreaterThanOrEqual(
            place === "teamSleeve" && far > 50 ? 0.8 : 1,
          );
          // Positive both ways, so neither mirrored nor upside down.
          const { width, height } = measured(spread, FACES[place]);
          for (const size of [width * scale, height * scale]) {
            expect(size).toBeGreaterThan(least);
            expect(size).toBeLessThan(most);
          }
        }
      },
    );
  });

  it("are on no other piece", () => {
    for (const part of ["pants", "collar", "undershirt", "chest_protector", "glove", "mask", "bat"])
      for (const facing of [-1, 1]) expect(markAt(part, "pad", facing, 0), part).toBe(0);
    for (const facing of [-1, 1]) {
      expect(markAt("cap", "bill", facing, 0)).toBe(0);
      expect(markAt("helmet", "lining", facing, 0)).toBe(0);
    }
    expect(markAt("catcher_helmet", "helmet", 1, 0), "behind the mask").toBe(0);
  });

  it("show the round patch on sleeves and the bare one on hats, the right way round", () => {
    const [sleeve, ...others] = PLACEMENTS.map(({ at }) => at);
    const [hats, team] = [others.slice(0, 3), others.slice(3)];
    expect(team).toEqual([TEAM_TILES.mascot, TEAM_TILES.letter, TEAM_TILES.letter]);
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

  it("are the team's own only for players of a team with a logo", () => {
    const logo = { id: "ct_a", name: "Hawks", city: "Fresno" };
    const uniformsOf = (spec: CharacterSpec) => {
      const uniforms: Record<string, { value: unknown }> = {};
      library.create(spec).object.traverse((o) => {
        const material = (o as SkinnedMesh).material as MeshStandardMaterial | undefined;
        material?.onBeforeCompile(
          { uniforms, vertexShader: "", fragmentShader: "" } as never,
          null as never,
        );
      });
      return uniforms;
    };
    const look = { ...player.look!, logo };
    const [first, second] = ["p1", "p2"].map((id) => uniformsOf({ ...player, id, look }));
    // Everybody's changes at once when the drawing arrives.
    expect(first.teamMarked).toBe(second.teamMarked);
    expect(first.teamMark).toBe(second.teamMark);
    expect(first.teamMark.value).not.toBe(first.leagueMark.value);
    for (const spec of [player, umpire]) {
      expect(uniformsOf(spec).teamMarked).toEqual({ value: 0 });
      expect(uniformsOf(spec).teamMarked).not.toBe(first.teamMarked);
    }
  });

  it("of the league are one small file that everybody shares", () => {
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
