import type {
  CheckedSwing,
  Foul,
  Hand,
  Launch,
  PitchFlight,
  Ratings,
  Strategy,
  SwingAnswer,
} from "../contract";
import { clamp, hypot, keep } from "../math";
import type { Dice } from "../random";
import { outsideBy } from "./umpire";

/**
 * What a swing comes to. A ball launched past a foul line is one a fielder may still catch: it is
 * played out, and is a foul only once it comes down. A tip is a foul too when the catcher drops it.
 */
export type SwingResult = { hit: "miss" } | { hit: "tip" | "foul" | "ball"; launch: Launch };
type RealSwing = Exclude<SwingAnswer, { swing: false } | { swing: "bunt" }>;

/** `room` is how far off a swing may be and still touch the ball, `drive` metres a second. */
const STYLE: Record<Strategy, { room: number; drive: number }> = {
  balanced: { room: 1, drive: 0 },
  aggressive: { room: 0.99, drive: 0.7 },
  patient: { room: 1, drive: 0 },
  contact: { room: 1.055, drive: -0.2 },
  power: { room: 0.93, drive: 0.8 },
};
/** Protecting the plate: a short swing that touches more and hits softer. */
const SHORT = { room: 1.38, drive: -4 };
/** With two strikes everyone shortens up a little. */
const TWO_STRIKES = { room: 1.07, drive: -0.5 };
const EITHER = { room: 1, drive: 0 };
/** A bat that is being held back seldom meets the ball, and never hard. */
const HELD_BACK = { room: 0.5, drive: -14 };
/** Between these, in full misses, the bat only tips the ball. */
const TIP = { from: 0.962, to: 1.015 };
/** Farther over or under the ball than this, the bat gets only a piece of it. */
const PIECE = 0.7;

/** How far off the bat may be, up or down and to the side, in zones, and in seconds. */
const ROOM = { y: 0.525, x: 1.1, at: 0.04 };
/** Degrees the ball turns for each second the bat is early or late. */
const TURN = 4600;
/** Share of its angle that a ball hit almost straight keeps; at the lines it keeps all of it. */
const MIDDLE = 0.5;
/** Degrees toward the batter's own side: any ball, one hit on top, and one hit hard in the air. */
const PULLED = { any: 3, onTop: 13, hard: 5 };
/** Degrees a ball goes up or down for each full miss: a bat over the ball beats it into the ground. */
const [UP, DOWN] = [39, 80];

export interface SwingBy {
  batter: Ratings;
  side: Hand;
  strategy: Strategy;
  strikes: number;
  /** Told to protect the plate. */
  protect: boolean;
}

/** Seconds from the first move of the bat until it would meet the ball. */
const SWING_TIME = 0.15;

/** How far the bat comes before a batter who tries to hold up gets it stopped. */
export const holdUp = (
  { at }: { at: number },
  batter: Ratings,
  dice: Dice,
): Pick<CheckedSwing, "reach" | "stops"> => {
  const reach = clamp(0.5 - batter.contact * 0.004 + dice.normal("reach") * 0.2, 0.05, 1);
  return { reach: keep(reach, 3), stops: keep(at - SWING_TIME * (1 - reach), 4) };
};

/** Past straight up, or straight down, a ball goes backwards. */
const tilted = (speed: number, tilt: number, spray: number): Launch => {
  const back = Math.abs(tilt) > 90;
  const turned = back ? spray + 180 : spray;
  return {
    speed: keep(speed, 2),
    angle: keep(back ? Math.sign(tilt) * 180 - tilt : tilt, 2),
    spray: keep(turned > 180 ? turned - 360 : turned, 2),
  };
};

/** What sort of foul it looks like to someone in the seats. */
export const foulKind = ({ angle, spray }: Launch): Exclude<Foul["kind"], "tip"> => {
  if (angle < -35) return "foot";
  if (angle >= 50) return "pop";
  if (Math.abs(spray) > 100) return "back";
  return angle < 25 ? "line" : "stands";
};
/** High enough, and near enough, that somebody may get under it. */
const isPlayable = ({ angle, spray }: Launch): boolean =>
  angle >= (Math.abs(spray) > 100 ? 82 : 25);

/** Contact follows from when and where the bat came through, never from a hit-or-out roll. */
export const swingAt = (
  flight: PitchFlight,
  swing: RealSwing,
  { batter, side, strategy, strikes, protect }: SwingBy,
  dice: Dice,
): SwingResult => {
  const style = STYLE[strategy];
  const held = swing.swing === "check";
  const cut = held ? HELD_BACK : protect ? SHORT : strikes === 2 ? TWO_STRIKES : EITHER;
  // The bat doesn't get all of a pitch that is out of reach.
  const room =
    style.room *
    cut.room *
    (1 + batter.contact * 0.002) *
    Math.max(0.3, 1 - Math.max(0, outsideBy(flight.spot)) * 0.95);
  const late = swing.at - flight.arrives;
  const under = (flight.spot.y - swing.aim.y) / (ROOM.y * room);
  const beside = (swing.aim.x - flight.spot.x) / (ROOM.x * room);
  const off = late / (ROOM.at * room);
  // Put this way round, a number that isn't one is a miss and never a ball with no speed.
  const miss = hypot(under, hypot(beside, off));
  if (!(miss <= TIP.to)) return { hit: "miss" };

  const pull = side === "R" ? -1 : 1;
  if (miss > TIP.from) {
    const turn = dice.normal("spray") * 6;
    const tilt = 180 * Math.sign(under || 1) - under * 8;
    return { hit: "tip", launch: tilted(flight.speed * 0.85, tilt, turn) };
  }
  // Early is pulled, late goes the other way. An inside pitch is met farther out in front.
  const turned = pull * (-late * TURN + 5 + flight.spot.x * pull * 6) + dice.normal("spray") * 8;
  if (Math.abs(under) > PIECE) {
    // Only a piece of it: off the top it goes straight down, off the bottom up and back.
    const thin = (Math.abs(under) - PIECE) / (1 - PIECE);
    const speed = flight.speed * (0.6 + 0.25 * thin) + dice.normal("exit") * 3;
    const wobble = dice.normal("angle") * 4;
    const tilt = under < 0 ? -40 - 70 * thin + wobble : Math.max(91, 98 + 52 * thin + wobble);
    const launch = tilted(speed, tilt, turned);
    return { hit: isPlayable(launch) ? "ball" : "foul", launch };
  }
  // A bat over the ball drives it down, a bat under it lifts it.
  const turnsBy = under < 0 ? DOWN : UP + 44 * under;
  const angle = 14 + under * turnsBy + dice.normal("angle") * 8;
  const flush = 1 - 1.05 * under * under - 0.3 * beside * beside - 0.35 * off * off;
  const speed = clamp(
    17 + 27 * flush + batter.power * 0.12 + style.drive + cut.drive + dice.normal("exit") * 4.6,
    12,
    53,
  );
  // Straight up, or straight down: behind the batter as often as not, and never in play.
  if (angle > 72) return { hit: "foul", launch: tilted(speed, 180 - angle, turned) };
  if (angle < -60) return { hit: "foul", launch: tilted(speed, angle, turned) };
  // Fair balls bunch toward the middle of the field, and grounders and hard hit flies are pulled.
  // What is foul stays as foul as it was.
  const fair = Math.min(1, Math.abs(turned) / 45);
  const onTop = clamp(-under * 3, 0, 1);
  const hard = clamp((speed - 38) / 8, 0, 1) * (1 - onTop);
  const spray =
    turned * (MIDDLE + (1 - MIDDLE) * fair) +
    pull * (PULLED.any + PULLED.onTop * onTop + PULLED.hard * hard) * (1 - fair * fair);
  const launch = tilted(speed, angle, clamp(spray, -180, 180));
  const beyond = Math.abs(spray) > 45;
  return { hit: beyond && !isPlayable(launch) ? "foul" : "ball", launch };
};

export const buntAt = (flight: PitchFlight, batter: Ratings, dice: Dice): SwingResult => {
  const reach = hypot(flight.spot.x, flight.spot.y);
  const roll = dice.chance("bunt") + Math.max(0, reach - 1) * 0.4 - batter.contact * 0.005;
  if (roll > 0.92) return { hit: "miss" };
  if (roll > 0.68) {
    // Half of them come off the top of the bat and go back, the others trickle foul.
    const speed = 9 + dice.chance("exit") * 6;
    const turn = (dice.chance("spray") - 0.5) * 60;
    const back = roll > 0.8;
    const wide = turn < 0 ? turn - 50 : turn + 50;
    return { hit: "foul", launch: tilted(speed, back ? 140 : -15, back ? turn : wide) };
  }
  return {
    hit: "ball",
    launch: {
      speed: keep(11 + dice.normal("exit") * 2, 2),
      angle: roll > 0.62 ? 50 : -20,
      spray: dice.chance("spray") < 0.5 ? -32 : 32,
    },
  };
};
