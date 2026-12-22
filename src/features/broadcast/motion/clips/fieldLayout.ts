import { hand } from "../arms";
import { pin } from "../clip";
import type { AuthoredClip, ClipBuilder } from "./shared";
import { gatherL, gatherR } from "./shared";
import { SLIDE_REACH, slideHead } from "./sliding";

/**
 * Full-stretch dive out of a run: off one foot, flat out along the way ahead, the ball taken just
 * above the grass, a slide on the chest with the glove up to show it, and up again. The body is
 * the headfirst slide's; a base stealer and a fielder leave the ground alike.
 */
export const fieldLayout: ClipBuilder = (params): AuthoredClip => {
  const dive = slideHead(params);
  const c = 0.46;
  const chest = SLIDE_REACH - 1.06;
  return {
    ...dive,
    markers: { plant: 0.34, catch: c },
    reach: { marker: "catch", with: "glove", before: 0.28, after: 0.22 },
    look: [
      [0, 0, 1.2, 9],
      [c, 0.1, 0.4, 4.4],
      [0.7, 0.1, 0.5, SLIDE_REACH + 0.6],
      [1.2, 0.1, 0.8, SLIDE_REACH + 0.6],
      [1.9, 1, 1.4, 14],
      [2.4, 1, 1.5, 16],
    ],
    armL: [
      ...dive.armL.slice(0, 1),
      [0.2, hand("l", [0.06, 0.2, 0.4], { elbow: [0.8, -0.2, -0.3], turn: -20 })],
      [0.36, hand("l", [0.04, 0.5, 0.16], { elbow: [0.9, 0, -0.3], turn: -60, flex: 0 })],
      [0.58, hand("l", [0.04, 0.5, 0.18], { elbow: [0.9, 0, -0.3], turn: -60, flex: 0 })],
      [0.8, hand("l", [0.06, 0.44, 0.3], { elbow: [0.9, 0, -0.2], turn: -40, flex: 0 })],
      // Up off the grass, so that everybody can see it is in there.
      [1.0, hand("l", [0.14, 0.32, -0.14], { elbow: [0.6, 0.3, 0.7], turn: -10, flex: 0 })],
      [1.32, hand("l", [0.14, 0.32, -0.14], { elbow: [0.6, 0.3, 0.7], turn: -10, flex: 0 })],
      [1.62, hand("l", [0.06, -0.1, 0.4], { elbow: [0.8, -0.2, -0.4], turn: 0 })],
      [2.3, gatherL],
    ],
    armR: [
      ...dive.armR.slice(0, 1),
      [0.2, hand("r", [0.12, 0.0, 0.34], { elbow: [0.8, -0.3, -0.4], turn: 50 })],
      [0.4, hand("r", [0.24, 0.16, 0.24], { elbow: [0.9, 0, -0.4], turn: 70, flex: -30 })],
      [0.62, pin("r", [-0.44, 0.1, chest + 0.62], { elbow: [0.9, 0.2, -0.4], turn: 80, flex: -55 })], // prettier-ignore
      [1.0, pin("r", [-0.42, 0.1, chest + 0.63], { elbow: [0.8, 0.2, -0.5], turn: 80, flex: -56 })], // prettier-ignore
      [1.34, pin("r", [-0.34, 0.11, chest + 0.66], { elbow: [0.7, 0.2, -0.7], turn: 80, flex: -58 })], // prettier-ignore
      [1.66, pin("r", [-0.28, 0.1, chest + 0.68], { elbow: [0.6, 0.2, -0.8], turn: 80, flex: -60 })], // prettier-ignore
      [2, hand("r", [0.12, -0.4, 0.25], { turn: 30 })],
      [2.36, gatherR],
    ],
  };
};
