import {
  BufferGeometry,
  Color,
  DoubleSide,
  Float32BufferAttribute,
  Mesh,
  MeshStandardMaterial,
  Vector3,
} from "three";

interface Panel {
  rows: number;
  cols: number;
  radial?: boolean;
  point: (u: number, v: number) => Vector3;
  color: number | ((u: number, v: number) => number);
}

interface Binding {
  path: (t: number) => Vector3;
  radius: number;
  steps: number;
  color: number;
}

/** Batch the shaped panels, welts and lacing of a piece of gear into one draw. */
export function panels() {
  const vertices: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const tint = new Color();

  function panel({ rows, cols, point, color, radial }: Panel) {
    const center = vertices.length / 3;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const u = i / cols;
        const v = j / rows;
        const p = point(u, v);
        const k = vertices.length / 3;
        vertices.push(p.x, p.y, p.z);
        tint.setHex(typeof color === "number" ? color : color(u, v));
        colors.push(tint.r, tint.g, tint.b);
        if (!i || !j) continue;
        const end = radial && i === cols ? k - cols : k;
        if (j === 1 && radial) indices.push(center, end, k - 1);
        else indices.push(k - cols - 2, end - cols - 1, end, k - cols - 2, end, k - 1);
      }
    }
  }

  function binding({ path, radius, steps, color }: Binding) {
    const x = new Vector3();
    const y = new Vector3(0, 0, 1);
    let center: Vector3;
    panel({
      rows: steps,
      cols: 4,
      color,
      point(u, v) {
        if (!u) {
          center = path(v);
          const tangent = path(Math.min(1, v + 0.001))
            .sub(path(Math.max(0, v - 0.001)))
            .normalize();
          x.crossVectors(tangent, y);
          if (x.lengthSq() < 0.001) x.crossVectors(tangent, new Vector3(0, 1, 0));
          x.normalize();
          y.crossVectors(x, tangent).normalize();
        }
        const a = u * 2 * Math.PI;
        return center
          .clone()
          .addScaledVector(x, Math.cos(a) * radius)
          .addScaledVector(y, Math.sin(a) * radius);
      },
    });
  }

  function finish(roughness: number, deform?: (point: Vector3) => void) {
    const geometry = new BufferGeometry();
    geometry.setIndex(indices);
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    const positions = new Float32BufferAttribute(vertices, 3);
    if (deform) {
      const pose = positions.clone();
      const p = new Vector3();
      for (let i = 0; i < pose.count; i++) {
        deform(p.fromBufferAttribute(pose, i));
        pose.setXYZ(i, p.x, p.y, p.z);
      }
      geometry.setAttribute("position", pose);
      geometry.computeVertexNormals();
      geometry.morphAttributes.position = [pose];
      geometry.morphAttributes.normal = [geometry.getAttribute("normal")];
      geometry.deleteAttribute("normal");
    }
    geometry.setAttribute("position", positions);
    geometry.computeVertexNormals();
    const material = new MeshStandardMaterial({ vertexColors: true, roughness, side: DoubleSide });
    return new Mesh(geometry, material);
  }
  return { panel, binding, finish };
}
