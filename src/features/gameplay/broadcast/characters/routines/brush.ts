import { MathUtils, Vector3 } from "three";

import { PLATE_HEIGHT } from "../../model/field";
import { panels } from "../panels";
import { type Body, plant, reach } from "./body";

const bristles = 0.086;

/** A wooden brush back and staggered bristle bundles in one equipment draw. */
export function plateBrush() {
  const { binding, finish } = panels();
  binding({
    path: (t) => new Vector3(0.145 * (t - 0.5), 0, 0),
    radius: 0.021,
    steps: 6,
    color: 0xb18d6b,
  });
  for (let i = 0; i < 17; i++) {
    const x = (i - 8) * 0.0084;
    binding({
      path: (t) => new Vector3(x * (1 + 0.09 * t), -bristles * t, 0.006 * (i % 2)),
      radius: 0.007,
      steps: 2,
      color: i % 2 ? 0x30251c : 0x574938,
    });
  }
  const brush = finish(0.87);
  brush.name = "plateBrush";
  brush.visible = false;
  return brush;
}

const { smoothstep } = MathUtils;
/** Shift weight onto the toes, fold forward and sweep twice across the
 * front of home plate. Keep the working edge level through both passes. */
export function cleanPlate(body: Body, t: number) {
  const { group, head, neck, spine, chest, brush, rear } = body;
  if (!brush) return;
  const crouch = smoothstep(t, 0.03, 0.32) * (1 - smoothstep(t, 0.68, 0.97));
  const stroke = Math.cos(3 * Math.PI * smoothstep(t, 0.28, 0.72));
  const x = 0.136 * stroke;
  plant(body, { drop: 0.501 * crouch, sway: x * 0.42 * crouch });
  spine.rotation.x += 1.29 * crouch;
  chest.rotation.y -= 0.22 * stroke * crouch;
  neck.rotation.x += 0.087 * crouch;
  head.rotation.x += 0.155 * crouch;
  const grip = group.localToWorld(new Vector3(-0.256, 0.926, 0.143));
  grip.lerp(new Vector3(x, PLATE_HEIGHT + bristles, 0.091 + 0.036 * stroke), crouch);
  const grasp = smoothstep(t, 0, 0.106) * (1 - smoothstep(t, 0.894, 1));
  reach(body, {
    side: rear,
    weight: grasp,
    point: grip,
    axis: new Vector3(1, 0, 0),
    outward: new Vector3(0, 0, 1),
    pole: group.localToWorld(new Vector3(-0.41, 0.44, 0.33)),
  });
  brush.visible = grasp > 0.95;
  const palm = group.getObjectByName("throwingPalm")!;
  brush.position.copy(group.worldToLocal(palm.localToWorld(new Vector3(0, 0.081, 0.038))));
}
