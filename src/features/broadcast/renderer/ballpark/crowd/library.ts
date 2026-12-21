import {
  BufferAttribute,
  BufferGeometry,
  DataTexture,
  HalfFloatType,
  InterleavedBuffer,
  InterleavedBufferAttribute,
  NearestFilter,
  RGBAFormat,
} from "three";

/** Reads `crowd.bin`; `scripts/broadcast/ballpark/crowd/build.py` documents the layout. */

interface LevelHeader {
  vertices: number;
  triangles: number;
  position: number;
  normal: number;
  skin: number;
  index: number;
}

interface Header {
  version: number;
  unitsPerMetre: number;
  seatHeight: number;
  parts: string[];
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
  /** The left eye; the right one mirrors it. */
  eye: readonly [number, number, number];
  mouth: readonly [number, number, number];
  /** Near to far. */
  levels: BufferGeometry[];
}

export interface CrowdLibrary {
  header: Pick<Header, "unitsPerMetre" | "parts" | "bones" | "headBones" | "poses">;
  bodies: Body[];
  /** One row per body and pose; three texels per bone. */
  matrices: DataTexture;
  poseCount: number;
  pose(name: string): number;
  dispose(): void;
}

const MAGIC = 0x43504c42; // "BLPC"

export const parseCrowd = (buffer: ArrayBuffer): CrowdLibrary => {
  const view = new DataView(buffer);
  if (buffer.byteLength < 8 || view.getUint32(0, true) !== MAGIC) {
    throw new Error("Not a crowd file");
  }
  const size = view.getUint32(4, true);
  const header = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 8, size))) as Header;
  if (header.version !== 3) throw new Error(`Unsupported crowd file version ${header.version}`);
  const base = 8 + size;

  const geometryOf = (l: LevelHeader): BufferGeometry => {
    const g = new BufferGeometry();
    const position = new Int16Array(buffer, base + l.position, l.vertices * 4);
    g.setAttribute("position", new BufferAttribute(position, 4));
    const normal = new Int8Array(buffer, base + l.normal, l.vertices * 4);
    const shading = new InterleavedBuffer(normal, 4);
    g.setAttribute("normal", new InterleavedBufferAttribute(shading, 3, 0, true));
    g.setAttribute("crease", new InterleavedBufferAttribute(shading, 1, 3, true));
    const skin = new Uint8Array(buffer, base + l.skin, l.vertices * 4);
    g.setAttribute("skin", new BufferAttribute(skin, 4));
    g.setIndex(new BufferAttribute(new Uint16Array(buffer, base + l.index, l.triangles * 3), 1));
    return g;
  };

  const width = header.bones * 3;
  const height = header.bodies.length * header.poses.length;
  const matrices = new DataTexture(
    new Uint16Array(buffer, base + header.matrices, width * height * 4),
    width,
    height,
    RGBAFormat,
    HalfFloatType,
  );
  matrices.minFilter = NearestFilter;
  matrices.magFilter = NearestFilter;
  matrices.needsUpdate = true;

  const bodies = header.bodies.map((b) => ({ ...b, levels: b.lods.map(geometryOf) }));
  const poses = new Map(header.poses.map((name, i) => [name, i]));
  return {
    header,
    bodies,
    matrices,
    poseCount: header.poses.length,
    pose: (name) => {
      const found = poses.get(name);
      if (found === undefined) throw new Error(`Unknown crowd pose "${name}"`);
      return found;
    },
    dispose: () => {
      matrices.dispose();
      bodies.forEach((b) => b.levels.forEach((g) => g.dispose()));
    },
  };
};

export const loadCrowd = async (baseUrl: string): Promise<CrowdLibrary> => {
  const root = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  const response = await fetch(`${root}broadcast/ballpark/crowd.bin`);
  if (!response.ok) throw new Error(`Crowd file unavailable (${response.status})`);
  return parseCrowd(await response.arrayBuffer());
};
