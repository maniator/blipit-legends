import type { Vec3 } from "../field/geometry";
import { elbowDown } from "./arms";
import { type FootGoal, type Frame, hipDrop } from "./frame";
import { recordedStroll } from "./recorded/people";
import { recordedFeet, recordedRun } from "./recorded/running";
import type { Side } from "./skeleton";
import { buildTrack, type Keys, sampleTrack, type Track } from "./tracks";
import type { MotionParams } from "./types";
import { clamp, DEG, lerp, smooth } from "./vec";

/**
 * Locomotion. The cycle advances with distance travelled, never with time: each foot is put down
 * at a spot and stays there while the body passes over it, whatever the speed does meanwhile.
 *
 * How the feet and the body move is recorded from real people. How long a step is at each speed
 * follows measured running, 3.5 to 9 m/s: Dorn, Schache and Pandy, J Exp Biol 215 (2012), table 2.
 */
export interface Gait {
  /** Metres covered by one full cycle (two steps). */
  stride: number;
  /** Where the ball of the foot lands and leaves, relative to the origin. */
  strike: number;
  toeOff: number;
  /** Airborne path of one foot: `[phase 0…1 of the swing, height, z, heelLift]`. */
  swing: Keys;
  /** Heel lift during stance: `[fraction of stance, degrees]`. Negative lands on the heel. */
  roll: Keys;
  width: number;
  /** Speed at which the gait looks as authored. */
  speed: number;
}

export const WALK: Gait = {
  stride: 1.52,
  strike: 0.42,
  toeOff: -0.38,
  swing: [
    [0, 0, -0.38, 54],
    [0.25, 0.09, -0.24, 48],
    [0.55, 0.05, 0.16, 12],
    [0.85, 0.045, 0.42, -16],
    [1, 0, 0.42, -18],
  ],
  roll: [
    [0, -18],
    [0.16, 0],
    [0.62, 0],
    [1, 54],
  ],
  width: 0.09,
  speed: 1.4,
};
const WALK_HEIGHT = 0.965;
const WALK_LEAN = 3;
/** Halfway up the recorded runners' bounce. */
const RUNNING_HEIGHT = 0.955;

export const JOG: Gait = { ...recordedFeet("jogA"), width: 0.055 };

export const RUN: Gait = { ...recordedFeet("run"), width: 0.05 };

/** As fast as anyone here gets, metres a second. */
const FLAT_OUT = 8.5;
/** 0 at the recorded runner's speed, 1 flat out. */
const drive = (speed: number): number => clamp((speed - RUN.speed) / (FLAT_OUT - RUN.speed), 0, 1);

interface GaitTracks {
  swing: Track;
  roll: Track;
}
const compiled = new Map<Gait, GaitTracks>();
const tracksOf = (gait: Gait): GaitTracks => {
  let tracks = compiled.get(gait);
  if (!tracks) {
    // Ghost keys carry the stance's backward motion into lift-off and touch-down, so the foot
    // meets the ground already moving with it.
    const { swing, strike, toeOff, stride } = gait;
    const span = strike - toeOff;
    const air = stride - span;
    const slip = 0.03;
    // Fore-aft position as a share of the way from lift-off to landing, so it fits any step.
    const along = (z: number): number => (z - toeOff) / span;
    const drift = (slip * air) / span;
    const [first, last] = [swing[0], swing[swing.length - 1]];
    tracks = {
      swing: buildTrack([
        [-slip, 0, drift, first[3]],
        ...swing.map(([u, height, z, lift]) => [u, height, along(z), lift]),
        [1 + slip, 0, 1 - drift, last[3]],
      ]),
      roll: buildTrack(gait.roll),
    };
    compiled.set(gait, tracks);
  }
  return tracks;
};

/** One step: where the body was when a foot came down, and how fast it was going. */
export interface Footfall {
  /** Distance travelled at the landing, metres. */
  at: number;
  speed: number;
  /** Change of speed, m/s². */
  push: number;
  /** Height of whatever is stepped on, metres. */
  rise?: number;
  /** How far to the left of its usual place the foot comes down. */
  aside?: number;
}

/** What `planFootfalls` lays steps over. */
export interface Journey {
  t0: number;
  t1: number;
  touches?: readonly Touch[];
  /** Start on the right foot, so the left one swings first. */
  onRight?: boolean;
}

/** Something on the way that a foot comes down on, such as a bag. */
export interface Touch {
  /** Metres along the way. */
  at: number;
  rise: number;
  /** Metres to the left of the way. */
  left: number;
}
/** Farther than this from its usual place, metres, a foot would have to be dragged there. */
const MOST_ASIDE = 0.2;
/** Something this far off to one side is for the foot on that side. */
const OFF_CENTRE = 0.03;

/** Everything about a step that depends on speed. */
interface Step extends Footfall {
  length: number;
  strike: number;
  contact: number;
}

/** Jogging grows into running: 0 at the recorded jog's pace, 1 at the recorded run's. */
const urgency = (gait: Gait, speed: number): number =>
  gait === WALK ? 0 : smooth((speed - JOG.speed) / (RUN.speed - JOG.speed));

const STEP_LENGTHS: readonly (readonly [speed: number, metres: number])[] = [
  [0, 0.5],
  [2, 0.95],
  [3.5, 1.31],
  [5.17, 1.7],
  [6.96, 1.99],
  [9, 2.07],
];

/**
 * Steps a second of someone starting to run, from the first one on: speed comes from longer steps.
 * Between 4.4 and 4.7 in ten men over ten metres (PMC5358026).
 */
const STARTING_RATE = 4.4;
const SHORTEST = 0.5;

/** Length of one step. Someone building up speed takes shorter, quicker ones. */
export const stepLength = (gait: Gait, speed: number, push = 0): number => {
  if (gait === WALK) return clamp(0.42 + 0.243 * speed, 0.4, 0.95);
  let i = 1;
  while (i < STEP_LENGTHS.length - 1 && STEP_LENGTHS[i][0] < speed) i += 1;
  const [[v0, l0], [v1, l1]] = [STEP_LENGTHS[i - 1], STEP_LENGTHS[i]];
  const steady = lerp(l0, l1, clamp((speed - v0) / (v1 - v0), 0, 1));
  const quick = Math.max(SHORTEST, speed / STARTING_RATE);
  return lerp(steady, Math.min(steady, quick), clamp(push / 4, 0, 1));
};

/**
 * Lays out the steps of one journey ahead of time. `distanceAt` never decreases. The left foot
 * lands at the start, or the right one, and a whole number of steps fits exactly, so the journey
 * ends in a landing; at speed it ends on the left foot, which is how a slide begins. Steps before
 * and after a touch are all a little longer or shorter, so that one comes down right on it.
 */
export const planFootfalls = (
  gait: Gait,
  distanceAt: (t: number) => number,
  { t0, t1, touches = [], onRight = false }: Journey,
): Footfall[] => {
  // Distance is read once at even moments; everything else comes from those readings.
  const count = Math.max(2, Math.ceil((t1 - t0) / 0.05));
  const tick = Math.max(1e-6, (t1 - t0) / count);
  const at = Array.from({ length: count + 1 }, (_, i) => distanceAt(t0 + i * tick));
  const between = (values: readonly number[], x: number): number => {
    const i = clamp(Math.floor(x), 0, count - 1);
    return lerp(values[i], values[i + 1], clamp(x - i, 0, 1));
  };
  /** Rate of change around a moment, over a stretch wide enough to smooth the path's corners. */
  const rate = (values: readonly number[], reach: number): number[] =>
    values.map((_, i) => {
      const [from, to] = [Math.max(0, i - reach), Math.min(count, i + reach)];
      return (values[to] - values[from]) / ((to - from) * tick);
    });
  const speed = rate(at, 2);
  const push = rate(speed, 2);
  const lengths = speed.map((v, i) => stepLength(gait, v, push[i]));
  // How many steps the way takes so far; the total may end in a fraction.
  const steps = [0];
  for (let i = 1; i <= count; i += 1) {
    steps.push(steps[i - 1] + ((at[i] - at[i - 1]) * 2) / (lengths[i - 1] + lengths[i]));
  }
  const raw = steps[count];
  // The left foot's steps are the even ones, counted from the one it would have started with.
  const lead = onRight ? 1 : 0;
  const whole =
    speed[count] > 3 && raw > 3
      ? 2 * Math.round((raw + lead) / 2) - lead
      : Math.max(1, Math.round(raw));
  // Whole steps, and where on the way, counted in raw ones, each of them falls.
  const anchors: { n: number; raw: number; rise?: number; aside?: number }[] = [{ n: 0, raw: 0 }];
  for (const { at: spot, rise, left } of touches) {
    let near = 0;
    while (near < count - 1 && at[near + 1] < spot) near += 1;
    const landing = spot - strikeAt(gait, speed[near]);
    if (landing <= at[0] || landing >= at[count]) continue;
    while (near > 0 && at[near] > landing) near -= 1;
    const x = near + (landing - at[near]) / Math.max(1e-9, at[near + 1] - at[near]);
    const last = anchors[anchors.length - 1];
    const here = between(steps, x);
    const taken = last.n + (here - last.raw) * (whole / raw);
    const odd = Number(left < 0 !== onRight);
    const n =
      Math.abs(left) < OFF_CENTRE ? Math.round(taken) : 2 * Math.round((taken - odd) / 2) + odd;
    const aside = left - ((n + lead) % 2 ? -1 : 1) * gait.width;
    if (Math.abs(aside) > MOST_ASIDE) continue;
    // Too close to an end to fit in without a stumble.
    if (n - last.n >= 2 && whole - n >= 2) anchors.push({ n, raw: here, rise, aside });
  }
  anchors.push({ n: whole, raw });
  const falls: Footfall[] = [];
  let i = 0;
  let leg = 1;
  for (let n = 0; n <= whole; n += 1) {
    while (n > anchors[leg].n) leg += 1;
    const [a, b] = [anchors[leg - 1], anchors[leg]];
    const goal = lerp(a.raw, b.raw, (n - a.n) / (b.n - a.n));
    while (i < count - 1 && steps[i + 1] < goal) i += 1;
    const x = n === whole ? count : i + (goal - steps[i]) / Math.max(1e-9, steps[i + 1] - steps[i]);
    falls.push({
      at: between(at, x),
      speed: between(speed, x),
      push: between(push, x),
      ...(n === b.n && { rise: b.rise, aside: b.aside }),
    });
  }
  return onRight ? [{ ...falls[0], at: 2 * falls[0].at - falls[1].at }, ...falls] : falls;
};

/** How far ahead of the body a foot lands. */
const strikeAt = (gait: Gait, speed: number): number => {
  const k = urgency(gait, speed);
  const own = gait === WALK ? WALK : JOG;
  const reach = clamp(stepLength(gait, speed) / lerp(own.stride / 2, RUN.stride / 2, k), 0.3, 1.1);
  return lerp(own.strike, RUN.strike, k) * reach;
};

/** Steps before, inside and after a plan; without one, steps of the gait's own length. */
const stepAt = (gait: Gait, falls: readonly Footfall[] | undefined, n: number): Step => {
  let fall: Footfall;
  let length: number;
  const count = falls ? falls.length - 1 : 0;
  if (!falls || count < 1) {
    length = gait.stride / 2;
    fall = { at: n * length, speed: gait.speed, push: 0 };
  } else if (n < 0) {
    length = falls[1].at - falls[0].at;
    fall = { ...falls[0], at: falls[0].at + n * length };
  } else if (n >= count) {
    length = falls[count].at - falls[count - 1].at;
    fall = { ...falls[count], at: falls[count].at + (n - count) * length };
  } else {
    length = falls[n + 1].at - falls[n].at;
    fall = falls[n];
  }
  const k = urgency(gait, fall.speed);
  const own = gait === WALK ? WALK : JOG;
  const reach = clamp(length / lerp(own.stride / 2, RUN.stride / 2, k), 0.3, 1.1);
  const strike = lerp(own.strike, RUN.strike, k) * reach;
  const toeOff = lerp(own.toeOff, RUN.toeOff, k) * reach;
  return { ...fall, length, strike, contact: strike - toeOff };
};

/** Values of a speed-dependent track, between the jog's and the sprint's. */
const sampleBoth = (gait: Gait, name: keyof GaitTracks, at: number, k: number): number[] => {
  const own = sampleTrack(tracksOf(gait === WALK ? WALK : JOG)[name], at);
  if (gait === WALK || k <= 0) return own;
  const fast = sampleTrack(tracksOf(RUN)[name], at);
  return own.map((v, i) => lerp(v, fast[i], k));
};

/**
 * How the recorded runner's foot swings through at `speed`, for clips that place their own steps:
 * share of the time in the air, height, share of the way from behind the hips to in front of them,
 * and heel lift in degrees. Lift-off and landing are left to the clip.
 */
export const swingRows = (speed: number): number[][] => {
  const k = urgency(RUN, speed);
  const vigor = clamp(speed / lerp(JOG.speed, RUN.speed, k), 0.35, 1.1);
  return Array.from({ length: 9 }, (_, i) => {
    const u = (i + 1) / 10;
    const [height, along, lift] = sampleBoth(JOG, "swing", u, k);
    return [u, Math.max(0, height * vigor), along, lift];
  });
};

/** A foot, given the step it last landed on and the one it will land on next. */
const footAt = (
  gait: Gait,
  { from, to, at }: { from: Step; to: Step; at: number },
  side: Side,
  vigor: number,
): FootGoal => {
  const usual = (side === "l" ? 1 : -1) * gait.width;
  const yaw = (side === "l" ? 5 : -5) * DEG;
  const gone = at - from.at;
  const k = urgency(gait, from.speed);
  if (gone < from.contact) {
    const spent = gone / from.contact;
    // Flat out, people push off right through the toes.
    const pitch = sampleBoth(gait, "roll", spent, k)[0] + 14 * drive(from.speed) * spent ** 3;
    const heel = pitch < 0 ? 0.13 * Math.sin(-pitch * DEG) : 0;
    return {
      ball: [usual + (from.aside ?? 0), heel + (from.rise ?? 0), from.strike - gone],
      yaw,
      pitch: pitch * DEG,
    };
  }
  const u = clamp((gone - from.contact) / (to.at - from.at - from.contact), 0, 1);
  const [height, along, lift] = sampleBoth(gait, "swing", u, lerp(k, urgency(gait, to.speed), u));
  const pitch = lift + 14 * drive(from.speed) * Math.max(0, 1 - 2 * u) ** 2;
  const z = lerp(from.strike - from.contact, to.strike, along);
  const heel = pitch < 0 ? 0.13 * Math.sin(-pitch * DEG) : 0;
  const ground = lerp(from.rise ?? 0, to.rise ?? 0, smooth(u * 1.6 - 0.3));
  const x = usual + lerp(from.aside ?? 0, to.aside ?? 0, smooth(u));
  const y = Math.max(0, height * vigor) + heel + ground;
  return { ball: [x, y, z], yaw, pitch: pitch * DEG };
};

/**
 * Puts a foot that was placed along a straight line down along the way as it really goes. In the
 * air it leans into the turn with the rest of the leg.
 */
const alongWay = (
  { ball: [side, high, z], yaw, pitch }: FootGoal,
  { way, bank }: { way?: MotionParams["way"]; bank: number },
): FootGoal => {
  const [x, y] = [side + high * Math.sin(bank), high * Math.cos(bank)];
  if (!way) return { ball: [x, y, z], yaw, pitch };
  const spot = way(z);
  return {
    ball: [spot.x + x * Math.cos(spot.yaw), y, spot.z - x * Math.sin(spot.yaw)],
    yaw: yaw + spot.yaw,
    pitch,
  };
};

export interface GaitMoment {
  travelled: number;
  speed: number;
  style: number;
  footfalls?: readonly Footfall[];
  turning?: number;
  way?: MotionParams["way"];
  /** Leaves the arms as recorded, for clips that bend the trunk further and hold them back after. */
  freeArms?: boolean;
}

/**
 * Degrees by which the recordings' turns of the spine bend our back too far forward: their
 * reference pose leans back a little. Measured from where their shoulders are over their hips.
 */
const STOOP = { jog: 9, run: 15 };

/** Speeds, metres a second, at which the arms begin to be driven harder and are driven hardest. */
const ARMS = { from: 4.4, to: 7.4 };

/** Steepest anyone leans into a turn, radians, and the sideways pull, m/s², that comes close to it. */
const BANK = { most: 0.3, pull: 9 };

/** Share of a step around a push-off in which a runner's hips come down for it and rise again. */
const GIVES = 0.5;
/** Farthest, metres, that hips or a foot make up for each other. */
const MOST_GIVE = 0.16;
/** Height, metres, from which a swinging foot goes all the way along with the hips. */
const HEEL_UP = 0.35;

/** How fast the recorded person was walking, metres a second in our size. */
const RECORDED_PACE = 0.95;

export const gaitFrame = (
  gait: Gait,
  { travelled, speed, style, footfalls, turning = 0, way, freeArms }: GaitMoment,
): Frame => {
  // The step under way: the last landing at or before this point.
  let n = Math.floor((2 * travelled) / gait.stride);
  if (footfalls && footfalls.length > 1) {
    const last = footfalls.length - 1;
    if (travelled < footfalls[0].at) n = -1;
    else {
      n = 0;
      while (n < last && footfalls[n + 1].at <= travelled) n += 1;
    }
  }
  const step = (i: number): Step => stepAt(gait, footfalls, i);
  const [now, next] = [step(n), step(n + 1)];
  const progress = clamp((travelled - now.at) / Math.max(1e-6, next.at - now.at), 0, 1);
  const onLeft = ((n % 2) + 2) % 2 === 0;

  const pace = footfalls ? lerp(now.speed, next.speed, progress) : speed;
  const k = urgency(gait, footfalls ? pace : gait.speed);
  const own = gait === WALK ? WALK : JOG;
  const vigor =
    clamp(Math.abs(pace) / lerp(own.speed, RUN.speed, k), 0.35, 1.1) * (1 + 0.12 * drive(pace));
  const phaseL = (progress + (onLeft ? 0 : 1)) / 2;
  const [before, after] = [step(n - 1), step(n + 2)];
  const standing = { from: now, to: after, at: travelled };
  const swinging = { from: before, to: next, at: travelled };
  const bank = BANK.most * Math.tanh((pace * turning) / BANK.pull);
  const bend = { way, bank };
  const footL = alongWay(footAt(gait, onLeft ? standing : swinging, "l", vigor), bend);
  const footR = alongWay(footAt(gait, onLeft ? swinging : standing, "r", vigor), bend);
  const push = lerp(now.push, next.push, progress);
  if (gait === WALK) {
    // Feet are placed by the plan, the rest of the body is someone's real walk in the same phase.
    const strides = Math.floor(n / 2) + phaseL + Math.round(style * 5);
    const size = clamp(Math.abs(pace) / RECORDED_PACE, 0.25, 1.35) * lerp(0.85, 1.15, style);
    const { pelvis, hips, chest, look, armL, armR } = recordedStroll(strides, size);
    const lean =
      WALK_LEAN * lerp(0.6, 1.1, clamp(vigor, 0, 1)) +
      clamp(push * 0.8, -2.4, 4.2) +
      (style - 0.5) * 2;
    return {
      pelvis: [pelvis[0], WALK_HEIGHT + pelvis[1], pelvis[2]],
      pelvisRot: [hips[0] * DEG, (hips[1] + lean * 0.5) * DEG, hips[2] * DEG],
      chestRot: [chest[0] * DEG, (chest[1] + lean * 0.7) * DEG, chest[2] * DEG],
      look: [12 * Math.sin(look[0] * DEG), 1.5 - 12 * Math.sin(look[1] * DEG), 12],
      armL,
      armR,
      footL,
      footR,
      gripL: 0.5,
      gripR: 0.4,
      bat: null,
    };
  }
  const { pelvis, hips, chest, gaze, armL, armR } = recordedRun({
    phase: phaseL,
    urgency: k,
    style,
    size: clamp(vigor, 0.6, 1.15),
    arms: clamp((pace - ARMS.from) / (ARMS.to - ARMS.from), 0, 1),
  });
  // The body leans into a start and into a sprint, and sinks and sits back against a stop.
  const lean =
    clamp(push * 5, -9, 20) + 4 * drive(pace) + (style - 0.5) * 3 - lerp(STOOP.jog, STOOP.run, k);
  // They come upright from the back more than from the hips, or the leg behind would bend too far.
  const inHips = lean * (lean > 0 ? 0.6 : 0.2);
  const sink = 0.012 + 0.045 * drive(pace) + 0.012 * clamp(-push, 0, 4);
  // The faster someone runs, the flatter.
  const height =
    RUNNING_HEIGHT + (pelvis[1] - RUNNING_HEIGHT) * (1 - 0.12 * k - 0.2 * drive(pace)) - sink;
  const trunk = {
    // Our feet are a little longer than theirs; further forward, the hips open as far as theirs did.
    pelvis: [
      pelvis[0] + height * Math.sin(bank),
      height * Math.cos(bank),
      pelvis[2] + lerp(0.045, 0.02, k),
    ] as Vec3,
    pelvisRot: [hips[0] * DEG, (hips[1] + inHips) * DEG, hips[2] * DEG - bank] as Vec3,
  };
  // Hips come down for a foot that pushes off far behind, and gently: half a step before and after it.
  // Farther down than this would be a collapse.
  const drop = Math.min(
    MOST_GIVE,
    Math.max(
      ...[before, now].map((fall, i) => {
        const off = fall.at + fall.contact;
        const away = Math.abs(travelled - off) / (GIVES * Math.max(1e-6, next.at - now.at));
        if (away >= 1) return 0;
        const side = (i === 1) === onLeft ? "l" : "r";
        const pushes = footAt(gait, { from: fall, to: next, at: off - 1e-4 }, side, vigor);
        return hipDrop(trunk, alongWay(pushes, { bank }), { side }) * smooth(1 - away);
      }),
    ),
  );
  const bent = hips[1] + chest[1] + lean;
  const pelvisAt: Vec3 = [trunk.pelvis[0], trunk.pelvis[1] - drop, trunk.pelvis[2]];
  // In the air it is the other way round: a foot out of reach comes along with the hips.
  const within = (foot: FootGoal, side: Side): FootGoal => {
    const [x, high, z] = foot.ball;
    // A heel that is up behind the thigh sinks with the hips, or the knee would fold shut.
    const y = high - drop * smooth(high / HEEL_UP);
    const over = hipDrop({ ...trunk, pelvis: pelvisAt }, { ...foot, ball: [x, y, z] }, { side });
    return { ...foot, ball: [x, y + Math.min(MOST_GIVE, over), z] };
  };
  return {
    ...trunk,
    pelvis: pelvisAt,
    chestRot: [chest[0] * DEG, (chest[1] + lean - inHips) * DEG, chest[2] * DEG + bank * 0.35],
    look: [12 * Math.sin(gaze * DEG) + 5 * bank, 1.62, 12],
    armL: freeArms ? armL : elbowDown(armL, bent),
    armR: freeArms ? armR : elbowDown(armR, bent),
    footL: within(footL, "l"),
    footR: within(footR, "r"),
    gripL: 0.55,
    gripR: 0.55,
    bat: null,
  };
};

/**
 * A steady run `ahead` metres past a landing of the left foot, as rows for clips that take over
 * from a run or hand over to one: turns and heel lift in degrees, feet as x, height, z, yaw, lift.
 */
export const runningRows = (speed: number, ahead: number, freeArms = false) => {
  const length = stepLength(RUN, speed);
  const footfalls = Array.from({ length: 6 }, (_, i) => ({ at: i * length, speed, push: 0 }));
  const frame = gaitFrame(RUN, {
    travelled: 2 * length + ahead,
    speed,
    style: 0.5,
    footfalls,
    freeArms,
  });
  const degrees = (turns: Vec3): number[] => turns.map((v) => v / DEG);
  const foot = ({ ball, yaw, pitch }: FootGoal): number[] => [...ball, yaw / DEG, pitch / DEG];
  return {
    step: length,
    pelvis: frame.pelvis as readonly number[],
    hips: degrees(frame.pelvisRot),
    chest: degrees(frame.chestRot),
    armL: frame.armL,
    armR: frame.armR,
    footL: foot(frame.footL),
    footR: foot(frame.footR),
  };
};
