import { MathUtils, type Object3D, Vector3 } from "three";

import { BOX_CHALK } from "../model/field";
import type { HandTargets } from "../model/types";
import { BAT_LENGTH } from "./bat";

type Exit = NonNullable<HandTargets["boxExit"]>;
const up = new Vector3(0, 1, 0);
const handle = 0.055;
const pivot = 0.48;
const release = (side: number) => new Vector3(0.366 * side, 1.25, 0.25);
const aim = (side: number) => new Vector3(0.688 * side, 0.16, -0.705).normalize();

/** Release in front of the lead shoulder, with both hands leaving
 * the same handle. Avoid pulling the bat down across the catcher's mask. */
export function unload(grip: Vector3, axis: Vector3, side: number, exit: Exit) {
  const letGo = MathUtils.smoothstep(exit.airborne, -0.18, 0);
  const lower = MathUtils.smoothstep(exit.airborne, 0, 0.42);
  grip.lerp(release(side), letGo);
  axis.lerp(aim(side), letGo);
  if (exit.finish === "take" || exit.finish === "prepare") {
    // On a walk, bring the barrel around the visor before lowering it.
    const around = 4 * letGo * (1 - letGo);
    grip.z += 0.09 * around;
    axis.z += 0.31 * around;
  }
  grip.y -= lower * 0.37;
  grip.x -= lower * side * 0.15;
  axis.normalize();
}

/** Replayable toss in the box frame. Rotate about the bat's balance
 * point, then let it rock onto the barrel and knob. No physics tick
 * or extra mesh. The existing actor owns this bat for the whole play. */
export function dropBat(actor: Object3D, bat: Object3D, sign: number, exit: Exit) {
  const t = exit.airborne;
  if (t < 0) return;
  // Let the barrel turn past the front edge of the box. A toss back
  // across the lead shoulder crosses the runner's first stride.
  const flight = 0.43;
  const u = Math.min(1, t / flight);
  const bounce = Math.max(0, Math.min(1, (t - flight) / 0.16));
  const rest = MathUtils.smoothstep(t, flight, 0.87);
  const direction = aim(sign);
  const center = release(sign).addScaledVector(direction, pivot - handle);
  direction.applyAxisAngle(up, sign * (1.95 * u + 0.22 * rest));
  direction.y = MathUtils.lerp(direction.y, 0.014, u) - 0.293 * Math.sin(u * Math.PI);
  direction.normalize();
  center.x += sign * (0.95 * u + 0.095 * rest);
  center.z -= 0.18 * u + 0.05 * rest;
  // Support both the 23 mm knob and the 33 mm barrel above the real
  // chalk mesh. The dirt and painted lines sit above the scene origin.
  const floor =
    BOX_CHALK + Math.max(0.023 + direction.y * pivot, 0.033 - direction.y * (BAT_LENGTH - pivot));
  center.y =
    Math.max(floor, MathUtils.lerp(center.y, floor, u) + 4.905 * flight * flight * u * (1 - u)) +
    0.038 * 4 * bounce * (1 - bounce);
  const base = center.addScaledVector(direction, -pivot).applyAxisAngle(up, exit.heading);
  base.add(new Vector3(...exit.origin));
  bat.visible = true;
  bat.position.copy(actor.worldToLocal(base));
  direction.applyAxisAngle(up, exit.heading - actor.rotation.y);
  bat.quaternion.setFromUnitVectors(up, direction);
}
