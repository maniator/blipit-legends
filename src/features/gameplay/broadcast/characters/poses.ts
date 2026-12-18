import type { HandTargets } from "../model/types";
import { divingCatch } from "./dive";
import { locomotion } from "./gait";
import type { AnimationName, BonePose, CharacterRole, Rotation } from "./types";

export type { BonePose, Rotation } from "./types";

const idle: BonePose = {
  leftUpperArm: [0, 0, -0.48],
  rightUpperArm: [0, 0, 0.48],
  leftForearm: [0.18, 0, 0],
  rightForearm: [0.18, 0, 0],
};

const stance: BonePose = {
  ...idle,
  hips: [0, 0, 0],
  leftThigh: [-0.31, 0, 0.11],
  rightThigh: [-0.31, 0, -0.11],
  leftShin: [0.57, 0, 0],
  rightShin: [0.57, 0, 0],
  leftFoot: [-0.26, 0, 0],
  rightFoot: [-0.26, 0, 0],
  upperChest: [0.13, 0.12, 0],
  neck: [-0.11, 1.21, 0],
  rightUpperArm: [-0.6, -0.6, -0.52],
  rightForearm: [-0.95, 0.15, 0.05],
  leftUpperArm: [-0.65, 0.45, 0.2],
  leftForearm: [-0.75, 0, -0.25],
};

const catcher: BonePose = {
  ...idle,
  hips: [0.16, 0, 0],
  upperChest: [0.08, 0, 0],
  neck: [-0.24, 0, 0],
  leftThigh: [-1.32, 0, 0.31],
  rightThigh: [-1.32, 0, -0.31],
  leftShin: [1.92, 0, 0],
  rightShin: [1.92, 0, 0],
  leftFoot: [-0.78, 0, 0],
  rightFoot: [-0.78, 0, 0],
  leftUpperArm: [-0.75, -0.72, -0.28],
  leftForearm: [-0.58, -0.25, 0],
  rightUpperArm: [0.28, 0.15, 0.65],
  rightForearm: [-0.15, 0, 0],
};

const pitchingLoad: BonePose = {
  ...idle,
  hips: [0, -0.37, 0],
  upperChest: [0.03, -0.5, 0],
  // Counter the winding shoulders to keep the plate in view.
  neck: [0.06, 0.81, -0.04],
  leftThigh: [-1.05, 0, 0.05],
  leftShin: [1.34, 0, 0],
  leftFoot: [-0.22, 0, 0],
  rightUpperArm: [-0.62, 0, -0.62],
  rightForearm: [-0.85, 0, 0],
  leftUpperArm: [-0.68, 0, 0.02],
  leftForearm: [-0.65, 0, 0],
};

const pitchRelease: BonePose = {
  ...idle,
  hips: [0.12, 0.3, -0.06],
  upperChest: [0.24, 0.46, -0.08],
  neck: [-0.26, -0.7, 0],
  rightUpperArm: [-1.45, -0.35, -0.75],
  rightForearm: [-0.15, 0.12, 0],
  leftUpperArm: [-0.22, 0.3, -0.3],
  leftForearm: [-1, 0, 0],
  leftThigh: [-0.46, 0, 0.13],
  leftShin: [0.48, 0, 0],
  rightThigh: [0.55, 0, -0.12],
  rightShin: [0.3, 0, 0],
};

const followThrough: BonePose = {
  ...pitchRelease,
  hips: [0.28, 0.7, 0],
  upperChest: [0.55, 0.28, -0.25],
  neck: [-0.66, -0.94, -0.11],
  rightUpperArm: [-0.25, 0.8, 0.3],
  rightForearm: [-0.38, 0.35, 0],
  rightThigh: [0.82, 0, -0.1],
  rightShin: [0.5, 0, 0],
};

// Anticipate the pitch above the front shoulder. The eyes finish tracking
// the last few degrees as the chin dips toward the point of contact.
const tracking: BonePose = {
  ...stance,
  neck: [-0.025, 1.05, 0],
  head: [0.055, -0.02, 0],
};
const plate: Rotation = [0.22, -0.14, 0];
const swingContact: BonePose = {
  ...stance,
  spine: [0.12, 0.39, 0.04],
  upperChest: [0.18, 0.46, 0.04],
  neck: [0.145, -0.195, 0.04],
  head: plate,
  leftUpperArm: [-0.98, 0.6, 0.4],
  leftForearm: [-0.13, 0, 0],
  rightUpperArm: [-0.98, 0.8, -0.25],
  rightForearm: [-0.22, 0, 0],
};

const swingFollow: BonePose = {
  ...swingContact,
  spine: [0.06, 0.65, -0.01],
  upperChest: [0.04, 0.91, -0.14],
  neck: [-0.05, 0.04, 0],
  head: [0, 0, 0],
  rightForearm: [-0.95, 0.25, 0.1],
  leftForearm: [-0.89, 0, 0.1],
};

function blend(a: BonePose, b: BonePose, amount: number): BonePose {
  const t = Math.max(0, Math.min(1, amount));
  const eased = t * t * (3 - 2 * t);
  const result: BonePose = {};
  for (const name of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const from = a[name] ?? [0, 0, 0];
    const to = b[name] ?? [0, 0, 0];
    result[name] = [
      from[0] + (to[0] - from[0]) * eased,
      from[1] + (to[1] - from[1]) * eased,
      from[2] + (to[2] - from[2]) * eased,
    ];
  }
  return result;
}

export function keyframes(frames: readonly [number, BonePose][], progress: number): BonePose {
  for (let i = 1; i < frames.length; i++) {
    const [end, pose] = frames[i];
    if (progress <= end) {
      const [start, prior] = frames[i - 1];
      return blend(prior, pose, (progress - start) / (end - start));
    }
  }
  return frames[frames.length - 1][1];
}

const umpireReady: BonePose = {
  ...idle,
  hips: [0.29, 0, 0],
  upperChest: [0.08, 0, 0],
  neck: [-0.35, 0, 0],
  leftThigh: [-1.09, 0, 0.22],
  rightThigh: [-1.09, 0, -0.22],
  leftShin: [1.42, 0, 0],
  rightShin: [1.42, 0, 0],
  leftFoot: [-0.62, 0, 0],
  rightFoot: [-0.62, 0, 0],
  leftUpperArm: [0.08, -0.3, -0.65],
  rightUpperArm: [0.08, 0.3, 0.65],
};
const pitcherSet: BonePose = {
  ...idle,
  leftUpperArm: [-0.5, -0.7, -0.46],
  rightUpperArm: [-0.5, 0.7, 0.46],
  leftForearm: [-0.95, -0.25, 0],
  rightForearm: [-0.95, 0.25, 0],
};
// Land the back foot under the throwing shoulder before the stride foot
// lifts. Keep the torso over the legs as the weight changes sides.
const recoverWeight: BonePose = {
  ...pitcherSet,
  upperChest: [0.18, 0.23, -0.06],
  neck: [-0.16, -0.22, 0],
  leftThigh: [-0.56, 0, 0.1],
  leftShin: [0.34, 0, 0],
  leftFoot: [0.22, 0, 0],
  rightThigh: [0.29, 0, -0.08],
  rightShin: [0.22, 0, 0],
  rightFoot: [-0.51, 0, 0],
};
const recoverStep: BonePose = {
  ...pitcherSet,
  leftThigh: [-0.65, 0, 0.09],
  leftShin: [1.05, 0, 0],
  leftFoot: [-0.32, 0, 0],
  rightThigh: [0.08, 0, -0.05],
  rightShin: [0.19, 0, 0],
  rightFoot: [-0.27, 0, 0],
};
function getBasePose(role: CharacterRole) {
  if (role === "batter") return stance;
  if (role === "catcher") return catcher;
  if (role === "umpire") return umpireReady;
  if (role === "pitcher") return pitcherSet;
  return idle;
}

const fieldPose: BonePose = {
  ...catcher,
  hips: [0.77, 0, 0],
  upperChest: [0.23, 0, 0],
  neck: [-0.71, 0, 0],
  leftThigh: [-1.9, 0, 0.31],
  rightThigh: [-1.9, 0, -0.31],
  leftShin: [2.18, 0, 0],
  rightShin: [2.18, 0, 0],
  leftUpperArm: [-0.35, 0.25, -0.35],
  leftForearm: [0.1, 0, 0],
  rightUpperArm: [-0.45, -0.1, 0.35],
  rightForearm: [0.2, 0, 0],
};

const highCatch: BonePose = {
  ...idle,
  leftUpperArm: [-1.5, 0, 0.9],
  leftForearm: [-0.3, 0, 0],
  rightUpperArm: [-0.8, 0, -0.42],
};

const slidePose: BonePose = {
  ...idle,
  hips: [-0.91, 0, 0],
  upperChest: [0.07, 0.05, 0],
  neck: [0.32, -0.09, 0],
  leftThigh: [-0.635, 0, -0.08],
  rightThigh: [-1.61, 0, -0.48],
  leftShin: [0.1, 0, 0],
  rightShin: [1.83, 0, 0],
  leftUpperArm: [-0.55, 0, -0.19],
  rightUpperArm: [-0.4, 0, 0.09],
};
const sitUp: BonePose = {
  ...slidePose,
  spine: [0.31, 0.09, 0],
  upperChest: [0.35, -0.13, 0.03],
  neck: [0.12, 0.09, 0],
  leftUpperArm: [1.2, 0.1, -0.73],
  leftHand: [1.4, 0.18, 0],
  leftForearm: [-0.25, 0, 0],
  rightUpperArm: [-0.71, 0.18, 0.72],
  rightForearm: [-0.49, 0, 0],
};
const strikeCall: BonePose = {
  ...idle,
  hips: [0.06, 0, 0],
  leftThigh: [-0.27, 0, 0.19],
  rightThigh: [-0.27, 0, -0.19],
  leftShin: [0.4, 0, 0],
  rightShin: [0.4, 0, 0],
  rightUpperArm: [-0.6, 0.12, -0.52],
  rightForearm: [-0.82, 0.1, 0.24],
};
const celebration: BonePose = {
  ...idle,
  spine: [-0.1, 0.14, 0],
  rightUpperArm: [-1.3, 0, -1.1],
  leftUpperArm: [-1.3, 0, 1.1],
  rightForearm: [-0.38, 0, 0],
};

// The throwing arm is free after the handshake. Mirror with the normal
// rig so a lefty can salute without lifting the mitt over a teammate.
const salute: BonePose = {
  ...idle,
  spine: [-0.06, 0.18, 0.08],
  neck: [-0.13, -0.32, 0],
  rightUpperArm: [-1.3, 0, -1.03],
  rightForearm: [-0.97, -0.1, 0],
};
const wave: BonePose = {
  ...salute,
  spine: [-0.04, 0.1, 0.045],
  rightUpperArm: [-1.5, 0.14, -0.88],
  rightForearm: [-1.35, 0.16, -0.18],
  rightHand: [0.18, 0, 0.24],
};
const pump: BonePose = {
  ...idle,
  spine: [0.1, -0.24, -0.08],
  neck: [0.14, 0.09, 0.05],
  rightUpperArm: [0.31, 0, 0.09],
  rightForearm: [-1.86, 0.12, 0],
  leftForearm: [-0.52, 0, 0],
};
const nod: BonePose = {
  ...idle,
  spine: [0.12, 0.03, 0],
  neck: [0.24, 0.08, -0.06],
  leftForearm: [-0.42, 0, 0],
  rightForearm: [-0.79, 0, 0],
};
const greetings: Record<NonNullable<HandTargets["celebration"]>, [number, BonePose][]> = {
  wave: [
    [0, idle],
    [0.31, salute],
    [0.48, wave],
    [0.64, salute],
    [0.77, wave],
    [1, idle],
  ],
  pump: [
    [0, idle],
    [0.3, wave],
    [0.48, pump],
    [0.65, { ...pump, spine: [-0.05, -0.09, 0], neck: [-0.08, 0, 0] }],
    [1, idle],
  ],
  nod: [
    [0, idle],
    [0.19, nod],
    [0.38, { ...nod, neck: [-0.19, -0.11, 0] }],
    [0.58, nod],
    [1, idle],
  ],
};

const secondaryLead: BonePose = {
  ...idle,
  hips: [0.21, 0, 0],
  upperChest: [0.17, 0, 0],
  neck: [-0.36, 0, 0],
  leftThigh: [-0.64, 0, 0.19],
  rightThigh: [-0.64, 0, -0.19],
  leftShin: [0.88, 0, 0],
  rightShin: [0.88, 0, 0],
  leftFoot: [-0.45, 0, 0],
  rightFoot: [-0.45, 0, 0],
  leftUpperArm: [-0.24, 0.3, -0.38],
  rightUpperArm: [-0.24, -0.3, 0.38],
  leftForearm: [-0.32, 0, 0],
  rightForearm: [-0.32, 0, 0],
};
const gloveTag: BonePose = {
  ...fieldPose,
  leftUpperArm: [-0.7, -0.5, -0.14],
  leftForearm: [-0.15, 0, 0],
};
const receiving: BonePose = {
  ...catcher,
  leftUpperArm: [-0.48, -0.72, -0.32],
  leftForearm: [-0.78, -0.12, 0],
};
function gesture(base: BonePose, target: BonePose, progress: number) {
  return keyframes(
    [
      [0, base],
      [0.42, target],
      [0.7, target],
      [1, base],
    ],
    progress,
  );
}

export function animationPose(
  animation: AnimationName,
  progress: number,
  role: CharacterRole,
  strideWeight = 1,
  greeting?: HandTargets["celebration"],
): BonePose {
  const base = getBasePose(role);
  switch (animation) {
    case "adjust-helmet":
      return gesture(
        idle,
        {
          ...idle,
          hips: [0.045, -0.1, 0],
          upperChest: [0.07, 0.05, 0],
          neck: [0.12, 0.09, 0],
          head: [0.05, 0, 0.055],
        },
        progress,
      );
    case "settle":
      return keyframes(
        [
          [0, idle],
          [
            0.52,
            {
              ...stance,
              neck: [0.32, 0.58, 0],
              hips: [0.07, -0.06, 0.06],
              leftThigh: [-0.47, 0, 0.1],
              leftShin: [0.72, 0, 0],
            },
          ],
          [1, stance],
        ],
        progress,
      );
    case "reset-stance": {
      const reset: BonePose =
        role === "pitcher"
          ? {
              ...idle,
              hips: [0.07, -0.23, 0],
              neck: [0.2, 0.32, 0],
              leftUpperArm: [-0.3, -0.3, -0.48],
              leftForearm: [-0.69, -0.41, 0],
            }
          : role === "catcher" || role === "umpire"
            ? {
                ...idle,
                hips: [0.1, 0, 0],
                neck: [-0.08, 0.18, 0],
                leftUpperArm: [-0.36, -0.31, -0.58],
                leftForearm: [-0.81, -0.2, 0],
              }
            : {
                ...idle,
                hips: [0.12, -0.12, 0],
                upperChest: [0.1, 0.14, 0],
                neck: [-0.2, 0.08, 0],
                leftThigh: [-0.19, 0, 0.075],
                leftShin: [0.31, 0, 0],
                rightThigh: [-0.13, 0, -0.075],
                rightShin: [0.23, 0, 0],
              };
      const shift: BonePose = { ...idle, neck: [0.04, -0.25, 0], hips: [0.04, 0.1, -0.045] };
      return keyframes(
        [
          [0, base],
          [0.14, reset],
          [0.49, shift],
          [0.78, reset],
          [1, base],
        ],
        progress,
      );
    }
    case "throw":
      if (role === "catcher")
        return keyframes(
          [
            [0, catcher],
            [0.35, { ...idle, hips: [0.12, -0.22, 0], upperChest: [0.1, -0.26, 0] }],
            [0.58, { ...idle, hips: [0.13, 0.18, 0], upperChest: [0.2, 0.32, 0] }],
            [0.76, { ...idle, hips: [0.18, 0.28, 0], upperChest: [0.25, 0.4, 0] }],
            [1, catcher],
          ],
          progress,
        );
      // An infielder takes a short pivot step through the relay. A full
      // pitching leg lift here would pull the covering foot off the bag.
      return keyframes(
        [
          [0, idle],
          [0.33, { ...idle, hips: [0.08, -0.18, 0], upperChest: [0.05, -0.39, 0] }],
          [
            0.58,
            {
              ...idle,
              hips: [0.11, 0.11, 0],
              upperChest: [0.15, 0.39, 0],
              leftThigh: [-0.31, 0, 0.07],
              leftShin: [0.26, 0, 0],
              rightThigh: [0.11, 0, -0.06],
            },
          ],
          [
            0.78,
            {
              ...idle,
              hips: [0.17, 0.25, 0],
              upperChest: [0.24, 0.41, -0.1],
              leftThigh: [-0.35, 0, 0.05],
              leftShin: [0.32, 0, 0],
              rightThigh: [0.14, 0, -0.06],
            },
          ],
          [1, idle],
        ],
        progress,
      );
    case "stretch":
    case "pitch":
      return keyframes(
        [
          [0, base],
          [0.33, animation === "stretch" ? blend(base, pitchingLoad, 0.5) : pitchingLoad],
          [0.58, pitchRelease],
          [0.8, followThrough],
          [0.904, recoverWeight],
          [0.955, recoverStep],
          [1, base],
        ],
        progress,
      );
    case "bunt": {
      const squared: BonePose = {
        ...swingContact,
        spine: [0.17, 0.28, 0.14],
        neck: [0.12, -0.11, -0.14],
      };
      const sightLine: BonePose = { ...squared, neck: [0, 0.36, -0.09], head: [0.1, -0.03, 0] };
      return keyframes(
        [
          [0, stance],
          [0.42, sightLine],
          [0.54, squared],
          [0.7, sightLine],
          [1, stance],
        ],
        progress,
      );
    }
    case "take":
      if (role !== "batter") return base;
      return keyframes(
        [
          [0, stance],
          [0.35, tracking],
          [0.54, { ...stance, neck: [0.3, 0.5, -0.06], head: plate }],
          [0.88, stance],
        ],
        progress,
      );
    case "practice":
    case "miss":
    case "swing":
    case "check":
      return keyframes(
        [
          [0, stance],
          [0.35, tracking],
          [
            0.54,
            animation === "check"
              ? { ...blend(stance, swingContact, 0.35), neck: [0.25, 0.28, -0.05], head: plate }
              : swingContact,
          ],
          [0.77, animation === "check" ? stance : swingFollow],
          [1, stance],
        ],
        progress,
      );
    case "run":
    case "walk": {
      const gait = locomotion(progress, animation === "walk");
      return strideWeight < 1 ? blend(idle, gait, strideWeight) : gait;
    }
    case "field":
    case "block":
      return gesture(base, fieldPose, progress);
    case "slide": {
      if (progress <= 0.72) return blend(base, slidePose, progress / 0.72);
      // Keep the heel over the bag as the torso comes up. Sweep the
      // supporting arm around the hip instead of through the infield.
      const u = (progress - 0.72) / 0.28;
      const frame = blend(slidePose, sitUp, u);
      const [x, y, z] = frame.leftUpperArm;
      frame.leftUpperArm = [x, y, z + (0.12 + u) * Math.sin(Math.PI * u)];
      return frame;
    }
    case "dive":
      return keyframes(divingCatch(base), progress);
    case "tag":
      return gesture(base, gloveTag, progress);
    case "catch":
    case "jump":
      return gesture(base, highCatch, progress);
    case "celebrate":
      return greeting
        ? keyframes(greetings[greeting], progress)
        : gesture(idle, celebration, progress);
    case "foul-call":
      return gesture(
        base,
        {
          ...idle,
          leftUpperArm: [-0.67, 0, 1.98],
          rightUpperArm: [-0.67, 0, -1.98],
          leftForearm: [-0.25, 0, 0],
          rightForearm: [-0.25, 0, 0],
        },
        progress,
      );
    case "call":
      return gesture(base, strikeCall, progress);
    case "receive":
      return gesture(base, receiving, progress);
    case "lead":
      return blend(idle, secondaryLead, progress);
    case "prepare":
      return base;
    case "idle":
      return readyPose(base, role, progress);
  }
}

function readyPose(base: BonePose, role: CharacterRole, progress: number): BonePose {
  const weight = Math.sin(progress * Math.PI * 2);
  const shoulder = base.upperChest ?? [0, 0, 0];
  const breath = Math.sin(progress * Math.PI) ** 2;
  const glance = role === "batter" ? 0.025 : role === "pitcher" ? 0.14 : 0.08;
  return {
    ...base,
    upperChest: [
      shoulder[0] - 0.045 * breath,
      shoulder[1] + weight * (role === "batter" ? 0.07 : 0.035),
      shoulder[2] + weight * 0.025,
    ],
    head: [0.035 * breath, -weight * glance, 0],
  };
}
