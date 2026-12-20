import { GLOVE_CLOSE } from "./actionClock";
import { type Assignment, carryPocket, relative, stance } from "./defensiveStance";
import { clamp01, distanceXZ, headingTo, HOME, interpolate } from "./field";
import { easeBetween } from "./pitchMotion";
import { directionPoint, stride, turn } from "./pose";
import { originOf } from "./pursuit";
import type { AnimatedPlayer } from "./types";

/** Leave the legs on their running cycle while the glove reaches overhead.
 * Follow through the catch, tuck the mitt, turn towards the infield and
 * take a shorter recovery step. Each pose comes from the current frame. */
export function airCatch(
  a: Assignment,
  route: AnimatedPlayer,
  { facing, plant, sign }: ReturnType<typeof stance>,
  p: number,
) {
  const { catchAt, player, pocket } = a;
  const origin = originOf(player);
  const distance = distanceXZ(origin, plant);
  const after = p - catchAt;
  const reach = easeBetween(after, -0.048, -0.004);
  const brake = clamp01(after / 0.062);
  const pivot = clamp01((after - 0.033) / 0.12);
  const run = route.motionProgress;
  const body = turn(route, route.heading, headingTo(plant, HOME), pivot);
  // After running back to the track, carry the glove in towards the
  // grass for a couple of steps instead of stopping against the wall.
  const back = pocket[2] > origin[2] + 9;
  const forward = easeBetween(after, 0.12, back ? 0.34 : 0.258);
  const step = forward * Math.min(back ? 2.45 : 0.82, distance * 0.09);
  const sway = back ? 0.095 * Math.sin(Math.PI * forward) * Math.sin(3 * Math.PI * forward) : 0;
  const { position, heading } = body;
  position[0] += step * Math.sin(heading);
  position[2] += step * Math.cos(heading);
  body.facing = directionPoint(body);
  const cradle = easeBetween(after, 0.007, 0.092);
  const relaxed = easeBetween(after, 0.142, 0.302);
  const ready = relative(plant, heading, { height: 1.21, forward: 0.375, left: sign * 0.35 });
  const take = interpolate(
    ready,
    after < 0 ? carryPocket(pocket, plant, heading - facing) : pocket,
    reach,
  );
  take[0] += position[0] - plant[0];
  take[2] += position[2] - plant[2];
  const glove = interpolate(
    take,
    relative(position, heading, {
      height: 1.24 - 0.24 * relaxed,
      forward: 0.36 - 0.13 * relaxed + sway,
      left: sign * (0.12 + 0.19 * relaxed),
    }),
    cradle,
  );
  // Bring the bare hand up just inside and below the web. Leave it
  // free for balance on over-the-shoulder takes until the turn home.
  const guard = reach * (back ? cradle : 1) * (1 - relaxed);
  const support = relative(position, heading, {
    height:
      0.89 + 0.2 * reach - 0.28 * relaxed + guard * (Math.min(1.53, pocket[1] - 0.235) - 1.09),
    forward: 0.13 + 0.12 * reach + 0.15 * guard - 0.13 * relaxed - sway,
    left: -sign * (0.29 - guard * 0.35),
  });
  body.hands = {
    glove,
    guard: 1,
    throwing: interpolate(
      support,
      relative(glove, heading, {
        height: glove[1] - 0.055,
        forward: 0.07,
        // Sweep around the thumb pad before the web closes. A straight
        // reach from below takes the palm through the outer leather.
        left:
          -sign *
          (0.118 + 0.052 * Math.sin(Math.PI * cradle) + 0.008 * easeBetween(after, 0.14, 0.17)),
      }),
      cradle * (1 - relaxed),
    ),
    squeeze: clamp01(after / GLOVE_CLOSE),
    holding: after >= 0 ? "glove" : undefined,
  };
  const finalStride = 0.52 * Math.sin(Math.PI * forward);
  // Shorter recovery strides use more cycles per metre. The run clip
  // contains three cycles over its unit interval and the walk has two.
  const returnStride = stride([0, 0, 0], [step, 0, 0], back) * (back ? 2 / 3 : 1);
  // Use distance *along* the run and the return step. Measuring from
  // the starting spot here would play the legs backwards on the turn.
  body.defense = {
    role: "pursuit",
    approach:
      after < -0.02
        ? {
            stride: run,
            weight: route.strideWeight ?? 1,
            blend: 1 - easeBetween(after, -0.048, -0.02),
          }
        : undefined,
    stride: (run + 0.34 * pivot + returnStride) % 1,
    track:
      after > 0.052
        ? interpolate(
            glove,
            relative(position, heading, { height: 1.36, forward: 2 }),
            easeBetween(after, 0.052, 0.15),
          )
        : undefined,
  };
  body.strideWeight =
    clamp01(distance / 9) *
    Math.max(
      1 - 0.46 * easeBetween(after, -0.048, 0) - 0.54 * brake,
      0.48 * Math.sin(Math.PI * pivot),
      finalStride,
    );
  body.motion = "catch";
  body.motionProgress = reach * 0.5 + 0.5 * clamp01(after / 0.15);
  return body;
}
