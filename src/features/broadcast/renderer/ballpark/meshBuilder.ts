import { BufferAttribute, BufferGeometry, Color } from "three";

export type Point = readonly [x: number, y: number, z: number];
type UV = readonly [number, number];

/**
 * Collects flat-shaded quads into one geometry, so a whole kind of structure is one draw call.
 * Without explicit texture coordinates, a quad is mapped in metres.
 */
export class MeshBuilder {
  private readonly positions: number[] = [];
  private readonly normals: number[] = [];
  private readonly colors: number[] = [];
  private readonly uvs: number[] = [];
  private readonly index: number[] = [];
  private readonly color = new Color();

  /** Counter-clockwise seen from the visible side. */
  quad(
    a: Point,
    b: Point,
    c: Point,
    d: Point,
    color: string,
    uv?: readonly [UV, UV, UV, UV],
  ): this {
    const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]] as const;
    const v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]] as const;
    const w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]] as const;
    const edge = Math.hypot(...u) > 1e-6 ? u : w;
    const other = Math.hypot(...v) > 1e-6 ? v : w;
    const n = [
      edge[1] * other[2] - edge[2] * other[1],
      edge[2] * other[0] - edge[0] * other[2],
      edge[0] * other[1] - edge[1] * other[0],
    ] as const;
    const size = Math.hypot(...n);
    if (size < 1e-9) return this;
    const width = Math.hypot(...edge);
    const height = Math.hypot(...other);
    const map = uv ?? ([[0, 0], [width, 0], [width, height], [0, height]] as const); // prettier-ignore
    const start = this.positions.length / 3;
    this.color.set(color);
    [a, b, c, d].forEach((p, i) => {
      this.positions.push(...p);
      this.normals.push(n[0] / size, n[1] / size, n[2] / size);
      this.colors.push(this.color.r, this.color.g, this.color.b);
      this.uvs.push(...(map[i] as UV));
    });
    this.index.push(start, start + 1, start + 2, start, start + 2, start + 3);
    return this;
  }

  /** Box with a base centre, half sizes and a yaw. */
  box(base: Point, half: Point, yaw: number, color: string): this {
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    const at = (x: number, y: number, z: number): Point => [
      base[0] + x * half[0] * cos + z * half[2] * sin,
      base[1] + y * half[1] * 2,
      base[2] - x * half[0] * sin + z * half[2] * cos,
    ];
    this.quad(at(-1, 0, 1), at(1, 0, 1), at(1, 1, 1), at(-1, 1, 1), color);
    this.quad(at(1, 0, -1), at(-1, 0, -1), at(-1, 1, -1), at(1, 1, -1), color);
    this.quad(at(1, 0, 1), at(1, 0, -1), at(1, 1, -1), at(1, 1, 1), color);
    this.quad(at(-1, 0, -1), at(-1, 0, 1), at(-1, 1, 1), at(-1, 1, -1), color);
    this.quad(at(-1, 1, 1), at(1, 1, 1), at(1, 1, -1), at(-1, 1, -1), color);
    return this.quad(at(-1, 0, -1), at(1, 0, -1), at(1, 0, 1), at(-1, 0, 1), color);
  }

  /** A round thing standing on `base`: rings of `[radius, height]`, from the bottom up. */
  turned(
    base: Point,
    rings: readonly (readonly [number, number])[],
    color: string,
    sides = 10,
  ): this {
    const at = (ring: number, i: number): Point => {
      const [r, y] = rings[ring]!;
      const a = (i / sides) * Math.PI * 2;
      return [base[0] + Math.sin(a) * r, base[1] + y, base[2] + Math.cos(a) * r];
    };
    for (let ring = 1; ring < rings.length; ring++)
      for (let i = 0; i < sides; i++)
        this.quad(at(ring - 1, i), at(ring - 1, i + 1), at(ring, i + 1), at(ring, i), color);
    return this;
  }

  /** Square bar between two points. */
  beam(from: Point, to: Point, thickness: number, color: string): this {
    const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]] as const;
    const length = Math.hypot(...d) || 1;
    const flat = Math.hypot(d[0], d[2]);
    const s: Point = flat > 1e-4 ? [d[2] / flat, 0, -d[0] / flat] : [1, 0, 0];
    const t: Point = [
      (d[1] * s[2] - d[2] * s[1]) / length,
      (d[2] * s[0] - d[0] * s[2]) / length,
      (d[0] * s[1] - d[1] * s[0]) / length,
    ];
    const h = thickness / 2;
    const corner = (p: Point, i: number): Point => {
      const a = i === 0 || i === 3 ? -h : h;
      const b = i < 2 ? -h : h;
      return [p[0] + s[0] * a + t[0] * b, p[1] + s[1] * a + t[1] * b, p[2] + s[2] * a + t[2] * b];
    };
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.quad(corner(from, i), corner(from, j), corner(to, j), corner(to, i), color);
    }
    return this;
  }

  /** Vertical or sloped band between two paths of equal length. */
  strip(low: readonly Point[], high: readonly Point[], color: string, uvScale?: UV): this {
    let run = 0;
    for (let i = 1; i < low.length; i++) {
      const a = low[i - 1] as Point;
      const b = low[i] as Point;
      const length = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
      const next = run + length;
      const uv = uvScale
        ? ([
            [run * uvScale[0], 0],
            [next * uvScale[0], 0],
            [next * uvScale[0], uvScale[1]],
            [run * uvScale[0], uvScale[1]],
          ] as const)
        : undefined;
      this.quad(a, b, high[i] as Point, high[i - 1] as Point, color, uv);
      run = next;
    }
    return this;
  }

  get empty(): boolean {
    return this.index.length === 0;
  }

  build(): BufferGeometry {
    const geometry = new BufferGeometry();
    const add = (name: string, data: number[], size: number): void => {
      geometry.setAttribute(name, new BufferAttribute(new Float32Array(data), size));
    };
    add("position", this.positions, 3);
    add("normal", this.normals, 3);
    add("color", this.colors, 3);
    add("uv", this.uvs, 2);
    geometry.setIndex(new BufferAttribute(new Uint32Array(this.index), 1));
    geometry.computeBoundingSphere();
    return geometry;
  }
}
