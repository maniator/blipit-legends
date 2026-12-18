import { Color, Vector3 } from "three";

import { panels } from "./panels";
import type { CharacterOptions } from "./types";

const TAU = Math.PI * 2;

/** All fittings use the v1 head joint as the origin, including the visor's
 * back edge. Head turns and body scaling carry the entire assembly together. */
export function headwear({ role, handedness, color }: CharacterOptions) {
  const helmet = role === "batter" || role === "runner" || role === "catcher";
  const mask = role === "catcher" || role === "umpire";
  const team = new Color(role === "umpire" ? "#161d25" : color);
  const shell = team.getHex();
  const seam = team.clone().multiplyScalar(0.48).getHex();
  const trim = team.clone().multiplyScalar(1.32).getHex();
  const { panel, binding, finish } = panels();
  const width = helmet ? 0.094 : 0.088;
  const depth = helmet ? 0.124 : 0.118;

  function crown(u: number, v: number) {
    const angle = u * TAU;
    const arc = v * Math.PI * 0.5;
    const rear = 0.061 + 0.015 * Math.cos(angle);
    const radius = Math.sin(arc) ** 0.83;
    const height = Math.cos(arc) ** 0.78;
    const dome = helmet ? 0.183 : 0.177;
    return new Vector3(
      width * radius * Math.sin(angle),
      rear + (dome - rear) * height,
      0.003 + depth * radius * Math.cos(angle),
    );
  }
  panel({
    rows: 12,
    cols: 36,
    radial: true,
    point: crown,
    color: (_, v) => (v === 1 ? seam : shell),
  });
  binding({ path: (t) => crown(t, 1), radius: 0.0024, steps: 36, color: seam });

  function visor(u: number, v: number) {
    const edge = u * 2 - 1;
    const base = crown(0.167 * edge, 1);
    const tip = new Vector3(
      Math.sin(edge * 1.38) * 0.094,
      0.07 - 0.016 * edge * edge,
      (mask ? 0.156 : 0.194) - edge * edge * (mask ? 0.045 : 0.068),
    );
    const p = base.lerp(tip, v);
    p.y += 0.002 * Math.sin(v * Math.PI);
    return p;
  }
  panel({ rows: 4, cols: 20, point: visor, color: shell });
  binding({ path: (t) => visor(t, 1), radius: 0.0023, steps: 20, color: seam });
  for (const u of [0, 1])
    binding({ path: (t) => visor(u, t), radius: 0.0019, steps: 4, color: seam });

  if (!helmet) {
    for (let i = 0; i < 6; i++) {
      binding({ path: (t) => crown(i / 6, t), radius: 0.00085, steps: 10, color: seam });
    }
    panel({
      rows: 3,
      cols: 10,
      radial: true,
      color: trim,
      point: (u, r) =>
        new Vector3(
          0.008 * r * Math.sin(u * TAU),
          0.182 - 0.006 * r * r,
          0.003 + 0.008 * r * Math.cos(u * TAU),
        ),
    });
  } else {
    const guards = role === "catcher" ? [-1, 1] : [handedness === "L" ? -1 : 1];
    for (const side of guards) {
      // Rounded ear flap with an actual opening and a rolled edge.
      function flap(u: number, v: number) {
        const a = u * TAU;
        const height = Math.sin(a);
        const breadth = Math.cos(a);
        return new Vector3(
          side * (0.096 + 0.004 * Math.sin(v * Math.PI) - 0.008 * v * v),
          0.024 + height * (0.011 + 0.048 * v),
          0.015 + breadth * (0.011 + 0.036 * v) + 0.011 * height * v,
        );
      }
      panel({ rows: 6, cols: 24, point: flap, color: (_, v) => (v === 0 ? seam : shell) });
      binding({ path: (t) => flap(t, 0), steps: 16, radius: 0.0024, color: seam });
      binding({ path: (t) => flap(t, 1), steps: 24, radius: 0.0021, color: seam });
    }
  }
  const gear = finish(helmet ? 0.31 : 0.86);
  gear.name = helmet ? "battingHelmet" : "cap";
  return gear;
}
