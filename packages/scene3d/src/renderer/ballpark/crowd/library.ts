import {
  BufferAttribute,
  BufferGeometry,
  type DataArrayTexture,
  DataTexture,
  HalfFloatType,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  NearestFilter,
  RGBAFormat,
} from "three";

import { addBuilds } from "./builds";
import { loadFaces } from "./faces";
import { bytesFrom, inflate, wordsFrom } from "./unpack";

/** Reads `crowd.bin` and `neighbours.bin`; `packages/scene3d/scripts/ballpark/fans/build.py` documents the layout. */

interface LevelHeader {
  vertices: number;
  triangles: number;
  position: number;
  normal: number;
  skin: number;
  uv: number;
  gape?: number;
  purse?: number;
  index: number;
}

interface Header {
  version: number;
  unitsPerMetre: number;
  seatHeight: number;
  /** How far a face moves at most, in metres. */
  gape: number;
  bones: number;
  headBones: [number, number];
  poses: string[];
  matrices: number;
  bodies: (Omit<Body, "levels"> & { lods: LevelHeader[] })[];
}

export interface Body {
  name: string;
  stature: number;
  neck: readonly [number, number, number];
  /** Middle of the skull. */
  crown: readonly [number, number, number];
  /** Has loose hair cut out of its picture. */
  strands: boolean;
  /** How light the shirt is in the photograph, so another colour can take its place. */
  cloth: number;
  /** Near to far. */
  levels: BufferGeometry[];
}

export interface CrowdLibrary {
  header: Pick<Header, "unitsPerMetre" | "gape" | "bones" | "headBones" | "poses">;
  bodies: Body[];
  /** One layer per body: photographs, with recolourable cloth or strands of hair in alpha. */
  faces: DataArrayTexture;
  /** One row per body and pose; three texels per bone. */
  matrices: DataTexture;
  poseCount: number;
  pose(name: string): number;
  dispose(): void;
}

const MAGIC = 0x43504c42; // "BLPC"

export const parseCrowd = async (
  buffer: ArrayBuffer,
  faces: DataArrayTexture,
): Promise<CrowdLibrary> => {
  const view = new DataView(buffer);
  if (buffer.byteLength < 8 || view.getUint32(0, true) !== MAGIC) {
    throw new Error("Not a crowd file");
  }
  const size = view.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, size))) as Header;
  if (header.version !== 6) throw new Error(`Unsupported crowd file version ${header.version}`);
  const data = await inflate(new Uint8Array(buffer, 8 + size));

  const geometryOf = (l: LevelHeader): BufferGeometry => {
    const g = new BufferGeometry();
    const position = new Int16Array(wordsFrom(data, l.position, l.vertices, 4).buffer);
    g.setAttribute("position", new BufferAttribute(position, 4));
    const normal = new Int8Array(bytesFrom(data, l.normal, l.vertices, 4).buffer);
    const shading = new InterleavedBuffer(normal, 4);
    g.setAttribute("normal", new InterleavedBufferAttribute(shading, 3, 0, true));
    const skin = bytesFrom(data, l.skin, l.vertices, 4);
    g.setAttribute("skin", new BufferAttribute(skin, 4));
    const uv = wordsFrom(data, l.uv, l.vertices, 2);
    g.setAttribute("uv", new BufferAttribute(uv, 2, true));
    for (const move of ["gape", "purse"] as const) {
      const at = l[move];
      if (at === undefined) continue;
      const by = new Int8Array(bytesFrom(data, at, l.vertices, 4).buffer);
      g.setAttribute(move, new BufferAttribute(by, 4, true));
    }
    g.setIndex(new BufferAttribute(wordsFrom(data, l.index, l.triangles, 3), 1));
    return g;
  };

  const width = header.bones * 3;
  const height = header.bodies.length * header.poses.length;
  const matrices = new DataTexture(
    wordsFrom(data, header.matrices, height, width * 4),
    width,
    height,
    RGBAFormat,
    HalfFloatType,
  );
  matrices.minFilter = NearestFilter;
  matrices.magFilter = NearestFilter;
  matrices.needsUpdate = true;

  const bodies = header.bodies.map((b) => {
    const levels = b.lods.map(geometryOf);
    // The two nearest levels follow two bones a point, and are seen well enough to need shading.
    addBuilds(levels, { stature: b.stature, neck: b.neck, units: header.unitsPerMetre, shaded: 2 });
    return { ...b, levels };
  });
  const poses = new Map(header.poses.map((name, i) => [name, i]));
  return {
    header,
    bodies,
    faces,
    matrices,
    poseCount: header.poses.length,
    pose: (name) => {
      const found = poses.get(name);
      if (found === undefined) throw new Error(`Unknown crowd pose "${name}"`);
      return found;
    },
    dispose: () => {
      matrices.dispose();
      faces.dispose();
      bodies.forEach((b) => b.levels.forEach((g) => g.dispose()));
    },
  };
};

const load = async (
  baseUrl: string,
  anisotropy: number,
  { file, prefix }: { file: string; prefix?: string },
): Promise<CrowdLibrary> => {
  const root = `${baseUrl.replace(/\/$/, "")}/broadcast/ballpark/`;
  const read = async (): Promise<ArrayBuffer> => {
    const response = await fetch(`${root}${file}`);
    if (!response.ok) throw new Error(`Crowd file unavailable (${response.status})`);
    return response.arrayBuffer();
  };
  const [buffer, faces] = await Promise.all([read(), loadFaces(root, anisotropy, prefix)]);
  return parseCrowd(buffer, faces);
};

export const loadCrowd = (baseUrl: string, anisotropy: number): Promise<CrowdLibrary> =>
  load(baseUrl, anisotropy, { file: "crowd.bin" });

/** The people who only sit near a viewer in the stands, at the nearest level of detail alone. */
export const loadNeighbours = (baseUrl: string, anisotropy: number): Promise<CrowdLibrary> =>
  load(baseUrl, anisotropy, { file: "neighbours.bin", prefix: "neighbours-" });
