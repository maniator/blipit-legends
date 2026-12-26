import type { GroundPoint, Vec3 } from "@blipit/scene3d/field/geometry";
import { distance, yawToward } from "@blipit/scene3d/field/geometry";
import { getMotionInfo, TAG_BAG } from "@blipit/scene3d/motion";
import type { MotionName } from "@blipit/scene3d/motion/types";
import type { Cosmetic } from "@blipit/scene3d/timeline/cosmetic";
import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";
import type { ActorRole } from "@blipit/scene3d/timeline/types";
import type { PitchEvent, StealEvent } from "@feat/gameplay/context/playEvents";

import type { ActorDraft } from "./actorDraft";
import { pullUp } from "./celebration/crossPlate";
import { wayHome } from "./dugoutWay";
import type { Bag } from "./fielding";
import { bagSpot, outerEdge } from "./fielding";
import { TO_FIRST } from "./recordedPlay";
import { offsetBy, routeLength } from "./route";
import type { ScriptDraft } from "./scriptDraft";

/** Seconds, contact to bag. */
export const FROM_LEAD = 3.75;
export const PER_BASE = 3.65;

const bagsBetween = (from: Bag | "batter", to: Bag): Bag[] => {
  const first = from === "batter" ? 0 : from + 1;
  return Array.from({ length: Math.max(0, to - first + 1) }, (_, i) => (first + i) as Bag);
};

/** When this runner naturally arrives, running hard from contact at `t`. */
export const naturalArrival = (from: Bag | "batter", to: Bag, t: number): number => {
  const legs = bagsBetween(from, to).length;
  if (legs === 0) return t;
  return t + (from === "batter" ? TO_FIRST : FROM_LEAD) + (legs - 1) * PER_BASE;
};

/** Seconds after contact that runners who don't wait for the ball set off. */
export const SETS_OFF = 0.22;
/** Seconds longer from a standing start on the bag than from a lead. */
export const FROM_BAG = 0.4;
/** Seconds up from which a runner on second or third goes back to the bag for a ball hit past the
 * infield, and how far from the plate it comes down. On third any fly will do. */
const GOES_BACK = { 1: { hang: 3.4, metres: 95 }, 2: { hang: 2.2, metres: 0 } } as const;

/** Whether anybody on this base would wait there, going by nothing but the ball in the air. */
export const everyoneWaits = (
  base: Bag,
  { hang, metres }: { hang: number; metres: number },
): boolean =>
  (base === 1 || base === 2) && hang > GOES_BACK[base].hang && metres >= GOES_BACK[base].metres;

/** Seconds after contact by which a runner is back on the bag. */
const BACK_BY = 1.7;

/** Back to the bag as a fly goes up, a foot on it and the eyes on whoever is under the ball. */
export const waitOnBag = (
  draft: ScriptDraft,
  role: ActorRole,
  { base, contactAt, lands, at }: { base: Bag; contactAt: number; lands: number; at: Vec3 },
): void => {
  const actor = draft.get(role);
  const bag = bagSpot(base);
  // Side on to the way ahead, which is to the right of someone facing the infield.
  const yaw = yawToward(bag, bagSpot((base + 1) as Bag)) + Math.PI / 2;
  const spot = offsetBy(bag, yaw, -TAG_BAG * actor.scale, 0);
  const back = Math.min(contactAt + BACK_BY, lands - 0.1);
  actor.go({ t0: contactAt + 0.3, t1: back, via: [spot], yaw });
  actor.settleFacing(back, yaw, 0.4);
  actor.loop("runner_tag", back, [at[0], at[2]]);
};

/** Off the bag at once when the ball is caught, or down. Returns how the run goes on. */
export const leaveBag = (draft: ScriptDraft, role: ActorRole, t: number) => ({
  start: draft.get(role).play("runner_tag_break", t + LEAVES, "run"),
  speed: 7.2,
});

/** Seconds after the catch that the push off the bag begins. */
const LEAVES = 0.12;

export type Finish = "through" | "slide" | "stop" | "round" | "score";

export interface Run {
  from: Bag | "batter";
  to: Bag;
  start: number;
  arrive: number;
  /** How the runner reaches the last bag. */
  finish: Finish;
  /** Speed carried in from a break, m/s. */
  speed?: number;
  /** Where a fielder is who has the ball or goes for it, whom runners have to go round. */
  around?: (t: number) => GroundPoint;
  /** What a slide is up against, and where its variety comes from. */
  slide?: { against: SlideAgainst; vary: Cosmetic };
  /** When a fielder has the ball at the last bag: whoever goes past it is back on it by then. */
  ballAt?: number;
}

/** Nobody who scores stops on the plate: on between the catcher and the umpire, slowing down. */
export const PAST_HOME: [GroundPoint, GroundPoint] = [
  [1.9, 0.7],
  [6.6, 1.2],
];
/** Back from there to the dugout on the other side, behind the umpire. */
const BEHIND_UMPIRE: GroundPoint[] = [
  [4.4, 3.6],
  [0.4, 4.9],
];
/** Seconds in which someone who scores standing up slows down past the plate: he turns first. */
const OVER_PLATE = 1.95;
/** Seconds after touching the plate that someone who scored turns for the dugout. */
export const SCORED = 1.6;
/**
 * `steal`: a tag right at the bag. `throw`: a tag that may come late. `force`: a foot on the bag.
 * It never says whether the runner is safe: the slide comes before the call.
 */
export type SlideAgainst = "steal" | "throw" | "force";

/** What a runner heading for a bag on a batted ball knows as the ball is hit. */
export const slidesAgainst = (
  { from, to }: { from: Bag | "batter"; to: Bag },
  occupied: readonly unknown[],
): SlideAgainst => {
  if (from === "batter") return to === 0 ? "force" : "throw";
  const pushed = occupied.slice(0, from).every(Boolean);
  return pushed && to === from + 1 ? "force" : "throw";
};

type Slide = Extract<MotionName, `slide_${string}`>;
export const isSlide = (motion: MotionName): motion is Slide => motion.startsWith("slide_");

/** The slide a runner picks. Only the picture depends on it: they arrive at the same moment. */
export const chooseSlide = (
  { to, against, hooks }: { to: Bag; against: SlideAgainst; hooks: boolean },
  vary: Cosmetic,
): Slide => {
  const roll = vary.next();
  // Nobody dives into a fielder's spikes on a double play or pops up in front of the throw, and
  // there is no tag to get round.
  if (against === "force") return "slide_feet";
  if (to === 3) {
    // Over the plate and past it: nothing to stop at and nothing to pop up from.
    if (hooks && roll < 0.4) return "slide_hook";
    return roll < 0.65 ? "slide_feet" : "slide_head";
  }
  if (against === "steal") {
    if (roll < 0.5) return "slide_head";
    return hooks && roll < 0.68 ? "slide_hook" : "slide_feet";
  }
  if (roll < 0.45) return "slide_popup";
  if (roll < 0.65) return "slide_head";
  return hooks && roll < 0.8 ? "slide_hook" : "slide_feet";
};

/** The same for one runner on one play, whatever the speed of the picture and the outcome. */
export const slideVariety = (event: PitchEvent | StealEvent, from: Bag | "batter"): Cosmetic =>
  cosmeticFor(`slide:${event.before.gameInstanceId ?? ""}:${event.seq}:${from}`);

/** What a slide puts on the bag, which is also where a tag goes. Left-handers slide mirrored. */
export const slidesWith = (slide: Slide, side: "L" | "R") => {
  const left = side === "R";
  if (slide === "slide_head") return left ? "handL" : "handR";
  return left === (slide === "slide_hook") ? "footL" : "footR";
};

/**
 * Where a slide meets a bag. Third lies wholly inside the line, so its near edge is farther in, and
 * home is the plate itself, which lies in front of its point.
 */
const slideEdge = (to: Bag): GroundPoint => {
  const [x, z] = outerEdge(to);
  if (to === 2) return [x + 0.24, z];
  return to === 3 ? [-0.08, -0.14] : [x, z];
};

/** Metres from a fielder that a runner goes by, and from a bag that there is room to do so. */
const GOES_ROUND = 1.6;
/** Runners swing wide before a bag, so a fielder this far from the line is in the way too. */
const SWINGS_WIDE = 3.4;
const BY_BAG = 2.5;
/** The same from where he set off with a lead. */
const AT_ONCE = 0.6;

interface Leg {
  from: GroundPoint;
  to: GroundPoint;
  t0: number;
  t1: number;
}
/** Where on a leg a runner is nearest to a fielder: metres along it, and how far left he stands. */
const meets = ({ from, to, t0, t1 }: Leg, spotAt: (t: number) => GroundPoint) => {
  const metres = distance(from, to);
  const [ux, uz] = [(to[0] - from[0]) / metres, (to[1] - from[1]) / metres];
  let nearest = { ahead: 0, aside: Infinity, apart: Infinity };
  for (let k = 0; k <= 1; k += 0.05) {
    const spot = spotAt(t0 + (t1 - t0) * k);
    const [dx, dz] = [spot[0] - from[0], spot[1] - from[1]];
    const [ahead, aside] = [dx * ux + dz * uz, dx * uz - dz * ux];
    const apart = Math.hypot(ahead - metres * k, aside);
    if (apart < nearest.apart) nearest = { ahead, aside, apart };
  }
  return { ...nearest, metres, ux, uz };
};

/** The way over the bags, with a bend round somebody who is in it as the runner comes by. */
const goingRound = (
  way: GroundPoint[],
  start: GroundPoint,
  { t0, t1, spotAt }: { t0: number; t1: number; spotAt: (t: number) => GroundPoint },
): GroundPoint[] => {
  const whole = routeLength([start, ...way]);
  let gone = 0;
  return way.flatMap((to, i) => {
    const from = i ? way[i - 1] : start;
    const at = t0 + ((t1 - t0) * gone) / whole;
    gone += distance(from, to);
    const leg = { from, to, t0: at, t1: t0 + ((t1 - t0) * gone) / whole };
    const { ahead, aside, apart, metres, ux, uz } = meets(leg, spotAt);
    if (ahead < (i ? BY_BAG : AT_ONCE) || ahead > metres - BY_BAG || apart >= SWINGS_WIDE)
      return [to];
    // The swing before a bag goes out to the right. Someone out there only has to be left there.
    const inTheSwing = aside <= -GOES_ROUND && i < way.length - 1;
    if (Math.abs(aside) >= GOES_ROUND && !inTheSwing) return [to];
    const by = inTheSwing ? 0 : aside + (aside > 0 ? -GOES_ROUND : GOES_ROUND);
    return [[from[0] + ux * ahead + uz * by, from[1] + uz * ahead - ux * by], to];
  });
};

/** Runs the bases, touching each one, and arrives exactly on time. */
export const runBases = (draft: ScriptDraft, role: ActorRole, run: Run): void => {
  const { from, to, start, arrive, finish, speed, around } = run;
  const actor = draft.get(role);
  const bags = bagsBetween(from, to);
  if (!bags.length) return;
  const way = [
    ...bags.slice(0, -1).map(bagSpot),
    finish === "slide" ? slideEdge(to) : outerEdge(to),
  ];
  const via = around
    ? goingRound(way, actor.where(start).at, { t0: start, t1: arrive, spotAt: around })
    : way;
  const bag = via[via.length - 1];
  const before = via.length > 1 ? via[via.length - 2] : actor.where(start).at;
  const heading = yawToward(before, bag);
  if (finish === "slide") {
    slideInto(draft, actor, { ...run, via, heading });
    return;
  }
  if (finish === "through") {
    actor.go({ t0: start, t1: arrive, via, from: speed, carry: true });
    const past: GroundPoint = [bag[0] + Math.sin(heading) * 6.5, bag[1] + Math.cos(heading) * 6.5];
    actor.go({ t0: arrive, t1: arrive + 1.7, via: [past], from: 7.4 });
    return;
  }
  if (finish === "score") {
    const [beside, onward] = PAST_HOME;
    actor.go({ t0: start, t1: arrive, via, from: speed, carry: true, onward: beside });
    actor.go({
      t0: arrive,
      t1: arrive + OVER_PLATE,
      via: [beside, onward],
      from: actor.speedAt(arrive - 0.02),
    });
    return;
  }
  if (finish === "round" && turnFor(run) > 0) {
    roundBag(actor, { ...run, via });
    return;
  }
  actor.go({ t0: start, t1: arrive, via, from: speed });
};

/** Metres a second on the way round with two outs, as on any hit, and the seconds to get to it. */
const FLAT_OUT = 7.6;
const GETS_GOING = 0.9;
/** Metres covered in the first `seconds`: the same first steps however soon the ball is caught. */
const coveredIn = (seconds: number): number =>
  seconds < GETS_GOING
    ? (FLAT_OUT * seconds * seconds) / (2 * GETS_GOING)
    : FLAT_OUT * (seconds - GETS_GOING / 2);
/** Seconds after a catch that whoever is running sees it, and how much longer some take. */
const SEES_CATCH = 0.1;
const SLOWER = 0.25;
/** Seconds below which there is no time to get going. */
const NO_TIME = 0.6;
/** Metres from a bag within which nobody changes pace. */
const NEAR_BAG = 4;

interface UntilGone extends Pick<Run, "around"> {
  from: Bag;
  start: number;
  gone: number;
}

/**
 * With two outs everybody runs as the ball is hit, whatever becomes of it, until it is `gone`.
 * Returns the bag last passed by then and the speed, for `runBases` to go on from; null for whoever
 * is home before that.
 */
export const runUntilGone = (
  draft: ScriptDraft,
  role: ActorRole,
  { from, start, gone, around }: UntilGone,
): { from: Bag; start: number; speed: number } | null => {
  const actor = draft.get(role);
  const bags = bagsBetween(from, 3);
  let [here, left] = [actor.where(start).at, coveredIn(gone - start)];
  const via: GroundPoint[] = [];
  let until = gone;
  for (const bag of bags) {
    const to = bagSpot(bag);
    const metres = distance(here, to);
    if (left > metres - NEAR_BAG && bag === 3) return null;
    if (left < metres - NEAR_BAG) {
      const k = Math.max(0, left) / metres;
      const stop: GroundPoint = [here[0] + (to[0] - here[0]) * k, here[1] + (to[1] - here[1]) * k];
      const way = [...via, stop];
      actor.go({
        t0: start,
        t1: until,
        via: around
          ? goingRound(way, actor.where(start).at, { t0: start, t1: until, spotAt: around })
          : way,
        carry: true,
        ramp: GETS_GOING,
        onward: to,
      });
      return { from: (bag - 1) as Bag, start: until, speed: actor.speedAt(until - 0.02) };
    }
    // Close to the bag they run on past it at the same pace, and only then slow down.
    const past = Math.max(NEAR_BAG, left - metres);
    until += (past - (left - metres)) / FLAT_OUT;
    left = past;
    via.push(to);
    here = to;
  }
  return null;
};

/**
 * With two out nobody waits for a catch. They run as if it were a hit or a home run until it is
 * made, and only then pull up. Tells when somebody is over the plate by then.
 */
export const runAnyway = (
  draft: ScriptDraft,
  role: ActorRole,
  { from, start, lands, around }: Omit<UntilGone, "gone"> & { lands: number },
): number | null => {
  const actor = draft.get(role);
  const reaction = cosmeticFor(`pulls-up:${actor.track.playerId}:${lands.toFixed(2)}`).next();
  const gone = lands + SEES_CATCH + reaction * SLOWER;
  if (gone - start < NO_TIME) return null;
  const running = runUntilGone(draft, role, { from, start, gone, around });
  if (running) {
    pullUp(actor, running.start);
    return null;
  }
  const arrive = naturalArrival(from, 3, start - SETS_OFF);
  runBases(draft, role, { from, to: 3, start, arrive, finish: "score", around });
  return arrive;
};

/**
 * Where a runner who is staying pulls up: metres past the bag, and outside the line. Nobody can stop
 * from a full run in less than the `least`.
 */
const TURN = { least: 6, far: 8, wide: 0.4 };
/** Metres a second on the way out there, and hurrying back; and the seconds to turn round. */
const SLOWS = 4;
const HURRIES_BACK = 4.5;
const TURNS_ROUND = 0.6;
/** Seconds that a foot is on the bag before the ball gets there. */
const TO_SPARE = 0.15;

/**
 * Metres past the bag that there is time for. Only first can be overrun: anywhere else a runner off
 * the bag is out as soon as he is tagged. 0 for pulling up on the bag itself.
 */
export const turnFor = ({ arrive, ballAt = Infinity }: Pick<Run, "arrive" | "ballAt">): number => {
  const time = ballAt - arrive - TO_SPARE - TURNS_ROUND;
  const far = Math.min(TURN.far, time / (1 / SLOWS + 1 / HURRIES_BACK));
  return far < TURN.least ? 0 : far;
};

/**
 * Touches the bag on the run, makes a wide turn toward the next one and pulls up to read the
 * ball. Whoever plans the rest brings them back.
 */
const roundBag = (
  actor: ActorDraft,
  { to, start, arrive, via, speed, ballAt }: Run & { via: GroundPoint[] },
): void => {
  const far = turnFor({ arrive, ballAt });
  const bag = via[via.length - 1];
  const next = bagSpot((to + 1) as Bag);
  const metres = distance(bag, next);
  const [dx, dz] = [(next[0] - bag[0]) / metres, (next[1] - bag[1]) / metres];
  // Outward is away from the middle of the diamond.
  const stop: GroundPoint = [
    bag[0] + dx * far - dz * TURN.wide,
    bag[1] + dz * far + dx * TURN.wide,
  ];
  const behind = via.length > 1 ? via[via.length - 2] : actor.where(start).at;
  actor.go({ t0: start, t1: arrive, via, from: speed, carry: true, onward: stop });
  actor.go({
    t0: arrive,
    t1: arrive + far / SLOWS,
    via: [stop],
    behind,
    from: actor.speedAt(arrive - 0.02),
  });
};

/** Full speed until the slide begins; the slide itself covers the last few metres. */
const slideInto = (
  draft: ScriptDraft,
  actor: ActorDraft,
  {
    to,
    start,
    arrive,
    via,
    heading,
    speed,
    slide: { against, vary } = {
      against: "throw",
      vary: cosmeticFor(`slide:${actor.track.playerId}`),
    },
  }: Run & { via: GroundPoint[]; heading: number },
): void => {
  const bag = via[via.length - 1];
  const point: Vec3 = [bag[0], 0.08, bag[1]];
  // The hook goes by on the right-hander's right, which is the side away from the tag at every bag.
  const slide = chooseSlide({ to, against, hooks: actor.side === "R" }, vary);
  const takeoff = actor.spotFor(slide, "touch", point, heading);
  const lead = getMotionInfo(slide).markers.touch ?? 0.7;
  const t1 = arrive - lead;
  actor.go({
    t0: start,
    t1,
    via: [...via.slice(0, -1), takeoff],
    from: speed,
    carry: true,
  });
  actor.settleFacing(t1, heading, 0.2);
  actor.sync({ motion: slide, marker: "touch", at: arrive });
  draft.sound(arrive - lead * 0.6, "slide", point, 0.7);
};

/** Back to first behind the bag, metres from the middle of it. */
const ROUND_FIRST: GroundPoint = [0.45, -1.3];

interface PartWay {
  base: Bag;
  t: number;
  ways?: number;
}
/** A few steps, `ways` metres, off a lead to see what becomes of the ball. Returns where to. */
export const partWay = (
  draft: ScriptDraft,
  role: ActorRole,
  { base, t, ways = 3.2 }: PartWay,
): GroundPoint => {
  const actor = draft.get(role);
  const [home, next] = [bagSpot(base), bagSpot((base + 1) as Bag)];
  const from = actor.where(t).at;
  const k = ways / distance(home, next);
  const out: GroundPoint = [from[0] + (next[0] - home[0]) * k, from[1] + (next[1] - home[1]) * k];
  actor.go({ t0: t + 0.2, t1: t + 1.5, via: [out] });
  return out;
};

/** Takes a few steps, `ways` metres toward the next bag, reads the ball, and returns once the way is `clear`. */
export const bluff = (
  draft: ScriptDraft,
  role: ActorRole,
  { base, t, ways, clear = t }: PartWay & { clear?: number },
): void => {
  const actor = draft.get(role);
  const home = bagSpot(base);
  const out = partWay(draft, role, { base, t, ways });
  const spot = besideBag(base);
  // Whoever takes a throw at first stands on the infield side of it.
  const via: GroundPoint[] =
    base === 0 ? [[home[0] + ROUND_FIRST[0], home[1] + ROUND_FIRST[1]], spot] : [spot];
  // A hitter who runs through first is past it by then.
  const back = Math.max(clear, t + (base === 0 ? 3.5 : 2.6));
  const t1 = back + routeLength([out, ...via]) / 2.6;
  actor.go({ t0: back, t1, via, yaw: yawToward(spot, [0, -14]) });
};

interface HeadIn {
  t: number;
  team: 0 | 1;
  jog?: boolean;
  /** A point to go through first, to keep out of somebody's way. */
  by?: GroundPoint;
}

/** Runner is caught out on the bases or finished scoring: off to the dugout. */
export const headIn = (
  draft: ScriptDraft,
  role: ActorRole,
  { t, team, jog = false, by }: HeadIn,
): number => {
  const actor = draft.get(role);
  const { at } = actor.where(t);
  const door = by ? [by, ...wayHome(by, team, role)] : wayHome(at, team, role);
  const round = at[0] > 1.5 && at[0] < 7.5 && at[1] > 0 && at[1] < 2 && door[0][0] < 0;
  const via = round ? [...BEHIND_UMPIRE, ...door] : door;
  const t1 = t + routeLength([at, ...via]) / (jog ? 3.6 : 2);
  actor.go({ t0: t, t1, via, from: actor.speedAt(t - 0.02) });
  actor.hide(t1);
  return t1;
};

/** Where a runner who owns a base stands: a foot on the bag, clear of the fielder covering it. */
export const besideBag = (base: Bag): GroundPoint => {
  const [x, z] = bagSpot(base);
  if (base === 0) return [x + 0.3, z + 0.22];
  if (base === 1) return [x + 0.32, z + 0.18];
  return [x - 0.3, z + 0.22];
};

/** Coming back to first from the turn, on the outfield side of whoever is holding the bag. */
const BACK_TO_FIRST: GroundPoint = [-0.9, -2];

/** Metres a second back to the bag with nobody after them. */
const STROLLS = 1.9;

export const settleOnBag = (
  draft: ScriptDraft,
  role: ActorRole,
  base: Bag,
  t: number,
  by = Infinity,
): void => {
  const actor = draft.get(role);
  const spot = besideBag(base);
  const { at } = actor.where(t);
  const [x, z] = bagSpot(base);
  const turned = base === 0 && x - at[0] > 1.5;
  const via: GroundPoint[] = turned ? [[x + BACK_TO_FIRST[0], z + BACK_TO_FIRST[1]], spot] : [spot];
  const metres = via.reduce((sum, p, i) => sum + distance(i ? via[i - 1] : at, p), 0);
  const t1 = Math.max(t + 0.5, Math.min(by, t + Math.max(1, metres / STROLLS + 0.3)));
  actor.go({ t0: t, t1, via, yaw: yawToward(spot, [0, -14]) });
};

/** Seconds after a slide, or after going straight through first, until someone comes back. */
const GETS_UP = 2.1;

/** Whoever is safe at a bag short of home gets a foot back on it, before the ball does. */
export const backToBag = (
  draft: ScriptDraft,
  role: ActorRole,
  { to, arrive, finish, ballAt = Infinity }: Pick<Run, "to" | "arrive" | "finish" | "ballAt">,
): void => {
  const far = turnFor({ arrive, ballAt });
  if (finish !== "round") settleOnBag(draft, role, to, arrive + GETS_UP);
  else if (far === 0) settleOnBag(draft, role, to, arrive + 0.5);
  else settleOnBag(draft, role, to, arrive + far / SLOWS + 0.1, ballAt - TO_SPARE);
};
