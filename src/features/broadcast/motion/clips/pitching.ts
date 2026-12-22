import { hand } from "../arms";
import { styled } from "../clip";
import {
  gloveArm,
  mixMoment,
  type Moment,
  playTake,
  recordedEvents,
  recordedMoment,
  rise,
  throwingWrist,
  tipped,
} from "../recorded/fielding";
import type { Keys } from "../tracks";
import { lerp } from "../vec";
import type { AuthoredClip, ClipBuilder } from "./shared";
import {
  at,
  heldReady,
  key,
  READY,
  readyArmL,
  readyArmR,
  STAND,
  standArmL,
  standArmR,
  still,
  stillArm,
} from "./shared";

/**
 * Right-handed delivery, origin on the rubber, home plate along +z. The body is sideways in the
 * set position, so its yaw is about -90 degrees (chest toward third base).
 */
export const HOME_LOOK = [0, 0.8, 18.4];
export const SET = {
  pelvis: [-0.02, 0.965, 0.19],
  hips: [-88, 4, 0],
  chest: [-2, 7, 0],
  footL: [-0.1, 0, 0.42, -80, 0],
  footR: [-0.1, 0, 0.0, -90, 0],
};
export const setArmL = hand("l", [-0.13, -0.24, 0.3], {
  elbow: [0.75, -0.65, 0],
  turn: 10,
  flex: 20,
});
export const setArmR = hand("r", [-0.09, -0.25, 0.27], {
  elbow: [0.75, -0.65, 0],
  turn: 10,
  flex: 25,
});

export const pitchSet: ClipBuilder = ({ style }) => ({
  ...heldReady(style, 0.25),
  pelvis: still(SET.pelvis),
  hips: still(SET.hips),
  chest: still(SET.chest),
  look: still(HOME_LOOK),
  armL: stillArm(setArmL),
  armR: stillArm(setArmR),
  footL: still(SET.footL),
  footR: still(SET.footR),
  gripL: [[0, 0.5]],
  gripR: [[0, 0.45]],
  waves: [{ on: "chest", at: 1, size: 0.8, cycles: 3 }],
});

interface Tempo {
  /** Which recorded pitcher. */
  take: "pitchA" | "pitchB";
  /** Front foot starts up, knee at the top, front foot lands, ball leaves the hand, back foot lands. */
  lift: number;
  top: number;
  plant: number;
  release: number;
  land: number;
  end: number;
  /** Height of the lifted foot. */
  kick: number;
  /** Whose delivery it is. */
  style: number;
  /** Steps back off the rubber with the front foot before the leg kick. */
  rocker: boolean;
}

const RUBBER = -0.1;
/**
 * The recorded men stride 66 percent of their height, professionals 75 to 85 (Fleisig et al. 1999):
 * everything goes this much farther toward the plate, on lower hips.
 */
const LONGER = 1.16;
const LOWER = 0.09;
const strided = (row: readonly number[], lower = 0): number[] => {
  const [x, y, z, ...rest] = row;
  return [x + RUBBER, y - lower, z * LONGER, ...rest];
};
/** How far the throw carries the pitcher past where the front foot landed. */
const CARRY = 0.26;
/** Where the lifted leg hangs at the top: knee up, shin down, as professionals carry it. */
const HANGING = (kick: number): readonly number[] => [-0.42, kick, 0.12, -98, 24];

const setMoment: Moment = {
  ...SET,
  armL: setArmL,
  armR: setArmR,
};

/** Glove and ball together in front of the chest while the knee is up. */
const gathered = (style: number): Pick<Moment, "armL" | "armR"> => {
  const high = styled(style, -0.14, 0.04);
  const elbow = [0.75, -0.65, 0] as const;
  return {
    armL: hand("l", [-0.12, high, 0.34], { elbow, turn: 10, flex: 20 }),
    armR: hand("r", [-0.09, high - 0.01, 0.31], { elbow, turn: 10, flex: 25 }),
  };
};

/**
 * Degrees each recorded man's trunk is brought over toward the glove side as the ball leaves, so
 * that it leans about 30 that way (13 toward the arm as the front foot lands), as measured on
 * hundreds of professionals. That is what lifts the ball to where they let it go: the recorded men
 * release it 30 centimetres lower.
 */
const OVER = { pitchA: 15, pitchB: 44 } as const;
/** How far the front leg braces and lifts the hips again as the ball leaves. */
const BRACED = { pitchA: 0.1, pitchB: 0.03 } as const;
/** Degrees the trunk goes on down after the ball is gone, hips and chest. */
const BOW = { pitchA: [12, 14], pitchB: [20, 22] } as const;
/** How far the back foot flies up behind meanwhile. */
const BACK_KICK = 0.42;
/** Some throw themselves after the ball less than others. */
const thrownAfter = (style: number): number => lerp(0.65, 1, (style * 2) % 1);
/** How much taller they stand on the back leg than the recorded men while the knee is up. */
const TALL = 0.05;
/** What is left of the height of the recorded front foot on its way down the mound. */
const LOW_STEP = 0.4;

/** A recorded pitcher from the set position to the fielding position in front of the mound. */
const delivery = (tempo: Tempo): AuthoredClip => {
  const { take, lift, top, plant, release: r, land, end, kick, rocker, style } = tempo;
  const events = recordedEvents(take);
  const pace: Keys = [
    [0, events.lift - (rocker ? lift * 0.62 : lift)],
    [lift, events.lift],
    [top, events.top],
    [plant, events.plant],
    [r, events.release],
    [r + 0.12, events.release + 0.13],
    [land, events.land],
    [end, events.land + 0.2],
  ];
  const after = thrownAfter(style);
  const landed = recordedMoment(take, events.land);
  // The throw carries him on: the back foot comes down past the front one, which has to catch up.
  const exit = {
    x: landed.footL[0] + RUBBER - READY.footL[0],
    z: landed.footL[2] * LONGER - READY.footL[2] + CARRY,
    yaw: 0,
  };
  const ready: Moment = {
    pelvis: at(0, READY.pelvis, exit.x, exit.z).slice(1),
    hips: READY.hips,
    chest: READY.chest,
    armL: readyArmL,
    armR: readyArmR,
    footL: at(0, READY.footL, exit.x, exit.z).slice(1),
    footR: at(0, READY.footR, exit.x, exit.z).slice(1),
  };
  const shape = (recorded: Moment, t: number): Moment => {
    let moment: Moment = {
      ...recorded,
      pelvis: strided(
        recorded.pelvis,
        LOWER * rise(t, top, plant - 0.14) * (1 - rise(t, r + 0.1, land)) -
          TALL * rise(t, lift, top - 0.1) * (1 - rise(t, top + 0.05, top + 0.3)) -
          BRACED[take] * rise(t, plant - 0.02, r) * (1 - rise(t, r + 0.06, r + 0.3)),
      ),
      footL: strided(recorded.footL),
      footR: strided(recorded.footR),
      armL: gloveArm(recorded.armL, t, { opens: top + 0.04, plant, release: r }),
      armR: throwingWrist(recorded.armR, t - r),
    };
    // Over the front leg as the arm comes round.
    const over = rise(t, plant - 0.06, r - 0.01) * (1 - rise(t, r + 0.08, r + 0.4));
    moment = { ...moment, ...tipped(moment, OVER[take] * over) };
    // The recorded men kick the leg out straight; the foot is brought in under the knee.
    const hung = 0.75 * rise(t, lift, top) * (1 - rise(t, top, plant - 0.08));
    moment = {
      ...moment,
      footL: mixMoment(moment, { ...moment, footL: HANGING(kick) }, { footL: hung }).footL,
    };
    // Then it goes down first and out along the slope, rather than over a hurdle.
    const [outX, high, far, ...turnedOut] = moment.footL;
    const low = high * lerp(1, LOW_STEP, rise(t, top + 0.02, top + 0.2));
    // Its knee stays a little bent until the heel is about to land.
    const back = 0.06 * rise(t, top + 0.12, plant - 0.18) * (1 - rise(t, plant - 0.14, plant));
    const out = [outX, Math.max(low, Math.min(high, 0.05)), far - back, ...turnedOut];
    moment = { ...moment, footL: out };
    // The ball stays in the glove until the knee comes down.
    const together = rise(t, lift * 0.4, lift + 0.1) * (1 - rise(t, top + 0.02, top + 0.24));
    moment = mixMoment(
      moment,
      { ...moment, ...gathered(style) },
      { armL: together, armR: together },
    );
    if (!rocker) {
      // It is picked up before it goes anywhere.
      const [x, y, ...rest] = moment.footL;
      const up = 0.05 * rise(t, 0.02, 0.1) * (1 - rise(t, lift, top));
      moment = { ...moment, footL: [x, y + up, ...rest] };
    }
    // Out of the set position. The front foot leaves it in the air, the back one never does.
    const joined = 1 - rise(t, 0, rocker ? lift * 0.8 : lift + 0.18);
    const front = rocker ? 1 : 1 - rise(t, 0.05, top);
    moment = mixMoment(moment, setMoment, { body: joined, footL: rocker ? 0 : front, footR: 0 });
    // Into the fielding position.
    const settled = mixMoment(moment, ready, {
      body: rise(t, r + 0.18, end - 0.14),
      footL: rise(t, land + 0.03, end - 0.09),
      footR: rise(t, r + 0.2, land - 0.02),
    });
    const [x, y, ...rest] = settled.footL;
    const step = 0.06 * rise(t, land - 0.03, land + 0.12) * (1 - rise(t, land + 0.18, end - 0.06));
    // The back foot stays clear of the dirt until it is where it is going.
    const [backX, backY, backZ, ...turned] = settled.footR;
    const clear = 0.03 * rise(t, r + 0.2, r + 0.3) * (1 - rise(t, land - 0.12, land - 0.02));
    // The throw pulls the chest down over the front leg, and the back foot flies up.
    const bow = after * rise(t, r - 0.02, r + 0.24) * (1 - rise(t, r + 0.4, end - 0.06));
    const kicked =
      after * BACK_KICK * rise(t, r + 0.06, r + 0.26) * (1 - rise(t, r + 0.3, land - 0.02));
    // It is dragged off the rubber by the hips, and its knee bends as it goes up.
    const dragged =
      0.06 * rise(t, plant - 0.04, r - 0.06) * (1 - rise(t, r + 0.1, r + 0.4)) + 0.3 * kicked;
    const [hipYaw, hipBend, hipRoll] = settled.hips;
    const [yaw, bend, roll] = settled.chest;
    return {
      ...settled,
      hips: [hipYaw, hipBend + BOW[take][0] * bow, hipRoll],
      chest: [yaw, bend + BOW[take][1] * bow, roll],
      footL: [x, y + step, ...rest],
      footR: [backX, backY + clear + kicked, backZ + dragged, ...turned],
    };
  };
  const played = playTake({ take, pace, from: 0, to: end, shape });
  return {
    ...played,
    duration: end,
    loop: false,
    markers: { plant, release: r },
    exit,
    look: [
      [0, ...HOME_LOOK],
      [end, ...HOME_LOOK],
    ],
    footL: rocker ? [...rockerStep(played.footL, lift)] : played.footL,
    gripL: [
      [0, 0.5],
      [end, 0.4],
    ],
    gripR: [
      [0, 0.7],
      [r - 0.01, 0.7],
      [r + 0.02, 0.2],
      [end, 0.35],
    ],
  };
};

/** From beside the other foot to where the recorded windup has it, behind and to the side. */
const rockerStep = (recorded: Keys, lift: number): Keys => {
  const [down, back] = [0.07, lift * 0.72];
  const spot = recorded.find(([t]) => t >= back) as readonly number[];
  const reach = (k: number): number[] => SET.footL.map((v, c) => lerp(v, spot[c + 1], k));
  const middle = reach(0.55);
  return [
    key(0, SET.footL),
    key(down, SET.footL),
    [(down + back) / 2, middle[0], 0.07, middle[2], middle[3], 14],
    ...recorded.filter(([t]) => t >= back),
  ];
};

export const pitchWindup: ClipBuilder = ({ style }) =>
  delivery({
    take: style < 0.5 ? "pitchA" : "pitchB",
    lift: 0.6,
    top: 1.12,
    plant: 1.66,
    release: 1.8,
    land: 2.44,
    end: 2.9,
    kick: styled(style, 0.5, 0.66),
    style,
    rocker: true,
  });

/** With runners on: straight from the set, a quicker and lower leg lift. */
export const pitchStretch: ClipBuilder = ({ style }) =>
  delivery({
    take: style < 0.5 ? "pitchB" : "pitchA",
    lift: 0.08,
    top: 0.42,
    plant: 0.88,
    release: 1.02,
    land: 1.66,
    end: 2.12,
    kick: styled(style, 0.26, 0.4),
    style,
    rocker: false,
  });

/** From the fielding position back to standing tall. */
export const pitchRecover: ClipBuilder = () => ({
  duration: 1.3,
  loop: false,
  markers: {},
  pelvis: [key(0, READY.pelvis), key(0.25, READY.pelvis), key(1.05, STAND.pelvis)],
  hips: [key(0, READY.hips), key(0.25, READY.hips), key(1.05, STAND.hips)],
  chest: [key(0, READY.chest), key(0.3, READY.chest), key(1.15, STAND.chest)],
  look: [
    [0, 0, 1, 18],
    [1.3, 0, 1.5, 15],
  ],
  armL: [
    [0, readyArmL],
    [0.3, readyArmL],
    [1.2, standArmL],
  ],
  armR: [
    [0, readyArmR],
    [0.3, readyArmR],
    [1.1, standArmR],
  ],
  footL: [
    key(0, READY.footL),
    key(0.35, READY.footL),
    [0.52, 0.26, 0.05, 0.12, 14, 12],
    key(0.7, STAND.footL),
  ],
  footR: [
    key(0, READY.footR),
    key(0.7, READY.footR),
    [0.86, -0.26, 0.05, 0.07, -15, 12],
    key(1.04, STAND.footR),
  ],
});
