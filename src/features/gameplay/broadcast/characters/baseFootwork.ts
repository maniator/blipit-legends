import { type Bone, MathUtils, type Object3D, Quaternion, Vector3 } from "three";

import { BAG_SIZE, BAG_TOP, BASES, FIRST_PLANT, FIRST_SHIFT, INFIELD_HEIGHT } from "../model/field";
import type { AnimatedPlayer, Vec3 } from "../model/types";
import { soleHeight, soleProfile } from "./gait";
import { solveLimb } from "./grip";

type Force = NonNullable<NonNullable<AnimatedPlayer["defense"]>["force"]>;
const { smoothstep } = MathUtils;
const vertical = new Vector3(0, 1, 0);
const edges = [-1, 1] as const;

/** The square is rotated 45 degrees. Test the studs along the entire
 * rolling sole, allowing a short run-up to lift before reaching the edge. */
function padLift(foot: Bone, ankle: Vector3, bag: Vec3) {
  const m = foot.matrixWorld.elements;
  let rise = 0;
  for (const [depth, z, width] of soleProfile) {
    for (const edge of edges) {
      const x = edge * width;
      const dx = ankle.x - bag[0] + m[0] * x - m[4] * depth + m[8] * z;
      const dz = ankle.z - bag[2] + m[2] * x - m[6] * depth + m[10] * z;
      const outside = (Math.abs(dx) + Math.abs(dz)) / Math.SQRT2 - BAG_SIZE / 2;
      rise = Math.max(rise, 1 - smoothstep(outside, 0.018, 0.115));
    }
  }
  const dirt =
    INFIELD_HEIGHT * (1 - smoothstep(Math.hypot(ankle.x - bag[0], ankle.z - bag[2]), 1.1, 1.6));
  return dirt + (BAG_TOP - dirt) * rise;
}

/** Apply foot marks after mixing the stride and receiving poses. Solving
 * only the final catch misses the other shoe crossing the pad on approach. */
export function baseFootwork(
  group: Object3D,
  model: Object3D,
  bones: ReadonlyMap<string, Bone>,
  mirror: boolean,
) {
  const sign = mirror ? -1 : 1;
  const hips = bones.get("hips")!;
  const point = new Vector3(),
    target = new Vector3(),
    knee = new Vector3(),
    pole = new Vector3(),
    step = new Vector3();
  const rotation = new Quaternion(),
    level = new Quaternion();

  function settle({ base, phase: t, facing, direction, relay }: Force) {
    const bag = BASES[base];
    const first = base === 1;
    const flat = 0.089 * model.scale.y;
    const advance = relay ? smoothstep(t, 0.004, 0.049) : 0;
    for (const leg of ["left", "right"]) {
      const lead = (leg === "left") !== mirror;
      const side = lead ? sign : -sign;
      const thigh = bones.get(leg + "Thigh")!,
        shin = bones.get(leg + "Shin")!,
        foot = bones.get(leg + "Foot")!;
      const release = first
        ? smoothstep(t, lead ? 0.052 : 0.016, lead ? 0.095 : 0.06)
        : relay
          ? smoothstep(t, lead ? 0.068 : 0.09, lead ? 0.122 : 0.144)
          : smoothstep(t, lead ? 0.012 : 0.06, lead ? 0.072 : 0.12);
      const load = smoothstep(t, first ? -0.034 : -0.06, first ? -0.005 : -0.019) * (1 - release);
      foot.getWorldPosition(point);
      rotation
        .copy(hips.quaternion)
        .multiply(thigh.quaternion)
        .multiply(shin.quaternion)
        .multiply(foot.quaternion);
      if (load > 0) {
        // At first, the throwing-side shoe finds the bag. A pivot
        // receives on the glove-side foot and strides toward first.
        let x = sign * (lead ? 0.093 : -0.067);
        let z = lead ? FIRST_PLANT + FIRST_SHIFT + 0.45 : 0.031;
        let angle = facing;
        let lift = lead ? 0 : BAG_TOP;
        if (!first) {
          const turn = Math.atan2(Math.sin(direction - facing), Math.cos(direction - facing));
          angle += turn * (lead ? advance : 0.45);
          x = sign * (lead ? 0.025 : -0.455);
          z = lead ? -0.035 + 0.458 * advance : -0.23;
          lift = lead ? BAG_TOP * (1 - advance) + 0.13 * Math.sin(Math.PI * advance) : 0;
        }
        target.set(
          bag[0] + x * Math.cos(angle) + z * Math.sin(angle),
          flat + lift,
          bag[2] - x * Math.sin(angle) + z * Math.cos(angle),
        );
        if (relay && !lead) {
          // As the throwing side unloads, step behind the outside
          // corner. This foot supports the return over the pad.
          const pivot = smoothstep(t, 0.045, 0.072);
          step.set(-sign * 0.32, flat + INFIELD_HEIGHT, -0.54).applyAxisAngle(vertical, direction);
          step.x += bag[0];
          step.z += bag[2];
          target.lerp(step, pivot);
          target.y += 0.085 * Math.sin(Math.PI * pivot);
        }
        point.lerp(target, load);
        point.y += 0.051 * Math.sin(Math.PI * release);
        level.setFromAxisAngle(vertical, angle - group.rotation.y);
        rotation.slerp(level, load);
      }
      const m = foot.matrixWorld.elements;
      const surface = padLift(foot, point, bag);
      const floor = surface + (1 - load) * soleHeight(m[5], -m[9], m[1]) + load * flat;
      if (!load && point.y >= floor) continue;
      const swing = relay && lead ? 0.062 * Math.sin(Math.PI * release) : 0;
      point.y = Math.max(point.y, floor + swing);
      shin.getWorldPosition(knee);
      group.localToWorld(pole.set(side * 0.44, 0.47, 0.78));
      knee.lerp(pole, Math.max(load, 0.1));
      solveLimb(thigh, shin, foot, point, knee);
      level.copy(hips.quaternion).multiply(thigh.quaternion).multiply(shin.quaternion).invert();
      foot.quaternion.copy(level.multiply(rotation));
    }
  }

  function pivot(cue: Force) {
    if (cue.base === 1) return;
    const { phase: t, relay } = cue;
    const load =
      smoothstep(t, -0.055, -0.012) *
      (1 - smoothstep(t, relay ? 0.07 : 0.015, relay ? 0.14 : 0.13));
    const drive = relay ? smoothstep(t, 0, 0.046) * (1 - smoothstep(t, 0.068, 0.117)) : 0;
    model.position.y -= model.scale.y * (0.147 * load + 0.027 * drive);
    model.position.z += 0.213 * drive;
    if (t >= -0.055 && (t <= 0 || relay)) settle(cue);
  }
  function footwork(cue: Force) {
    if (!cue.relay || cue.phase <= 0) settle(cue);
  }
  return { footwork, pivot };
}
