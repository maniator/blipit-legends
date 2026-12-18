import type { Object3D } from "three";

import type { Routine } from "../../model/routines";
import { rehearse } from "./batter";
import { collectBody } from "./body";
import { cleanPlate } from "./brush";
import { prepareDefense } from "./defense";

/** Resolve the skinned joints once per pooled actor. Base motion is freshly
 * sampled each frame, so pause and backward seeks never accumulate offsets. */
export function createRoutineRig(group: Object3D, handedness: "L" | "R") {
  const body = collectBody(group, handedness);
  if (!body) return;
  return (routine?: Routine) => {
    if (body.brush) body.brush.visible = false;
    if (!routine) return;
    if (routine.kind === "brush") {
      cleanPlate(body, routine.time);
      return;
    }
    if (!body.bat) return prepareDefense(body, routine);
    rehearse(body, routine);
  };
}
