import type { Object3D } from "three";

import type { Routine } from "../../model/routines";
import { rehearse } from "./batter";
import { collectBody, envelope } from "./body";
import { cleanPlate } from "./brush";
import { prepareDefense } from "./defense";
import { exchangeBat } from "./exchange";
import { positionSleeve } from "./training";

/** Resolve the skinned joints once per pooled actor. Base motion is freshly
 * sampled each frame, so pause and backward seeks never accumulate offsets. */
export function createRoutineRig(group: Object3D, handedness: "L" | "R") {
  const body = collectBody(group, handedness);
  if (!body) return;
  return (routine?: Routine, inCircle = false) => {
    if (body.brush) body.brush.visible = false;
    if (body.sleeve) body.sleeve.visible = false;
    if (inCircle) {
      if (routine) rehearse(body, routine);
      positionSleeve(body, routine);
      return;
    }
    if (!routine) return;
    if (routine.kind === "watch") {
      const weight = envelope(routine.time);
      body.neck.rotation.y += (body.group.position.x > 0 ? 1 : -1) * weight * 0.63;
      body.head.rotation.x += 0.095 * weight;
      return;
    }
    if (routine.kind === "offer-bat" || routine.kind === "accept-bat")
      return exchangeBat(body, routine);
    if (routine.kind === "brush") {
      cleanPlate(body, routine.time);
      return;
    }
    if (!body.bat) return prepareDefense(body, routine);
    rehearse(body, routine);
  };
}
