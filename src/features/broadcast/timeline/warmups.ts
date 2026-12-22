import type { DefensivePosition, GroundPoint, Vec3 } from "@blipit/scene3d/field/geometry";
import {
  BALL_RADIUS,
  benchSpot,
  bullpenSpot,
  distance,
  SECOND,
  yawToward,
} from "@blipit/scene3d/field/geometry";
import { groundHeight } from "@blipit/scene3d/field/ground";
import { getMotionInfo } from "@blipit/scene3d/motion";
import type { MotionName } from "@blipit/scene3d/motion/types";
import { flight } from "@blipit/scene3d/timeline/ballistics";
import type { Cosmetic } from "@blipit/scene3d/timeline/cosmetic";
import { toLocal } from "@blipit/scene3d/timeline/sampling";
import type { ActorRole, BallSegment } from "@blipit/scene3d/timeline/types";

import type { BallDraft } from "./ballDraft";
import { spotAt } from "./keepApart";
import type { ScriptDraft } from "./scriptDraft";

/**
 * What the side in the field does between innings: the pitcher throws to the catcher, the first
 * baseman rolls grounders to the infield, the outfielders play long toss, and the catcher ends it
 * with a throw to second. All of it is fitted into a wait that somebody else decided on. Whatever
 * has no time is left out, so a warm-up can never hold up the game.
 */

/** Something worth pointing a camera at. The broadcast chooses the angle. */
export interface WarmupMoment {
  t: number;
  until: number;
  subject: ActorRole;
  what: "warmup_pitch" | "throw_to_second" | "infield_grounder" | "long_toss";
}

interface Post {
  at: GroundPoint;
  yaw: number;
}

export interface WarmupOptions {
  /** When the pitcher comes set for the first real pitch. */
  ready: number;
  /** Where everyone belongs by then. */
  posts: ReadonlyMap<ActorRole, Post>;
  /** Someone is on base already, as in extra innings, so nothing is thrown past them. */
  occupied: boolean;
  /** When a coach on the way to the box is between the mound and the plate. */
  crossing: number | null;
  vary: Cosmetic;
}

export interface Warmups {
  /** When the pitcher has the ball for good. */
  armed: number;
  moments: WarmupMoment[];
}

/** The pitcher has the ball this long before they are ready, to take the sign for the first pitch. */
const armedBefore = (): number => getMotionInfo("pitch_sign_nod").duration + 1.4;
/** Whoever threw it to them, a pitcher facing second or third has to turn round first. */
const TURN_HOME = 2.4;
/** The last spare ball is off the field this long before, so whoever threw it can walk back. */
const CLEARED_BEFORE = 0.3;
const WALK = 1.7;
/** Nobody whirls round to walk half a step: a throw or two from their spot, fielders stay there. */
export const CLOSE_ENOUGH = 1.1;
/** How far off a fielder stops who does walk back to it. */
const NEARBY = 0.6;

/** Farther than a few steps they jog. */
const walkBack = (metres: number): number => metres / (metres < 4 ? WALK : 3.3) + 0.6;

/** The pitcher and the catcher have marks of their own to be on. */
const EXACT = 0.35;

/** Throwing and catching at half effort, seconds. */
const CATCH_TO_THROW = 1.9;
const QUIET = 0.35;
/** Easy throws arrive at the chest; nobody has to reach for them. */
const EASY = { catchMotion: "field_catch_chest" } as const;

const spotOf = (posts: WarmupOptions["posts"], role: ActorRole): Post => {
  const post = posts.get(role);
  if (!post) throw new Error(`No post for ${role}`);
  return post;
};

/** Back to where they belong, or only round to face the right way. */
const settle = (draft: ScriptDraft, role: ActorRole, post: Post, from: number): void => {
  const actor = draft.get(role);
  const t0 = Math.max(from, actor.idleFrom);
  const metres = distance(actor.where(t0).at, post.at);
  const marked = role === "P" || role === "C";
  if (metres < (marked ? EXACT : CLOSE_ENOUGH)) {
    actor.face(t0, post.yaw);
    return;
  }
  // Round first and then off, on the feet and not on the spot.
  const off = marked ? t0 : actor.face(t0, post.at);
  // Near their spot is near enough for a fielder, and leaves time to be still for the pitch.
  const start = actor.where(t0).at;
  const k = marked ? 1 : 1 - NEARBY / metres;
  const to: GroundPoint = [
    start[0] + (post.at[0] - start[0]) * k,
    start[1] + (post.at[1] - start[1]) * k,
  ];
  actor.go({ t0: off, t1: off + walkBack(metres * k), via: [to], yaw: post.yaw });
};

/** A turn right round takes this long, and whoever catches or throws has to have made it. */
const TURNED_BEFORE = 1.9;

/** Turns to where someone will be, in time, so nobody has to whip round as the ball arrives. */
const turnTo = (
  draft: ScriptDraft,
  role: ActorRole,
  other: ActorRole,
  { from, by }: { from: number; by: number },
): void => {
  const actor = draft.get(role);
  actor.face(Math.max(from, actor.idleFrom), draft.get(other).where(by).at);
};

/* ---------------------------------------------------------------- pitcher and catcher */

/** Seconds a warm-up pitch is in the air: easier than any in the game. */
const PITCH_SECONDS = 0.6;
/** The catcher stands up and waits for the pitcher to walk back and turn round, then lobs it. */
const RETURN_AFTER = 2.6;
const LOB = 1;
/** From the ball coming back until the pitcher comes set again. */
const BREATH = 0.7;
const SET = 0.5;
const windupLead = (): number => getMotionInfo("pitch_windup").markers.release ?? 1.65;
const pitchEvery = (): number => PITCH_SECONDS + RETURN_AFTER + LOB + BREATH + SET + windupLead();

const warmupPitch = (
  draft: ScriptDraft,
  release: number,
  { posts, vary, ball }: Pick<WarmupOptions, "posts" | "vary"> & { ball: BallDraft },
): number => {
  const pitcher = draft.get("P");
  const start = release - windupLead();
  pitcher.loop("pitch_set", start - SET);
  const catcher = draft.get("C");
  // Not before they have turned round again after the last throw.
  catcher.loop("catcher_crouch", Math.max(catcher.idleFrom, catcher.arrival, start - 0.6));
  pitcher.sync({ motion: "pitch_windup", marker: "release", at: release, then: "stand" });
  const caught = release + PITCH_SECONDS;
  const mitt: Vec3 = [vary.range(-0.2, 0.2), vary.range(0.5, 0.95), 1.15];
  ball.hold(start - SET, "P", "throwing");
  ball.fly(flight(release, caught, pitcher.hand("throwing", release), mitt));
  const { root } = catcher.frame(caught);
  catcher.sync({
    motion: "catcher_receive",
    marker: "catch",
    at: caught,
    then: "catcher_crouch",
    target: toLocal(root, catcher.scale, mitt),
  });
  catcher.reach("glove", caught, mitt, 0.22);
  ball.hold(caught, "C", "glove");
  draft.sound(caught, "glove_pop", mitt, 0.6);
  settle(draft, "P", spotOf(posts, "P"), release + 0.9);
  return caught;
};

/** Back to the pitcher in an easy arc. Returns when it gets there. */
const lobBack = (
  draft: ScriptDraft,
  ball: BallDraft,
  { caught, posts }: { caught: number; posts: WarmupOptions["posts"] },
): number => {
  const release = caught + RETURN_AFTER;
  const arrive = release + LOB;
  draft.throwTo({ from: "C", to: "P", release, arrive, ball, gain: QUIET, ...EASY });
  settle(draft, "C", spotOf(posts, "C"), release + 0.7);
  return arrive;
};

/** The ways a last warm-up pitch can end, and how long each takes from its release. */
interface Ending {
  seconds: number;
  /** What the pitcher needs after that until they face the plate again. */
  turning: number;
  /** Who takes the throw to second, and who gets it next. Nobody when it just goes back. */
  bag?: "2B" | "SS";
  corner?: "3B";
}

const TO_SECOND = 1.25;
const POP_UP = 1.35;
const AT_THE_BAG = 1.7;
const AROUND = 1.05;
const plainEnding: Ending = { seconds: PITCH_SECONDS + RETURN_AFTER + LOB, turning: 0 };
const throwDown = (bag: "2B" | "SS", corner?: "3B"): Ending => ({
  bag,
  corner,
  turning: TURN_HOME,
  seconds:
    PITCH_SECONDS + POP_UP + TO_SECOND + AT_THE_BAG + AROUND + (corner ? CATCH_TO_THROW + 0.9 : 0),
});

/** In front of the bag, where the throw comes in. */
const BAG: GroundPoint = [SECOND[0] + 0.5, SECOND[1] + 0.9];
/** How long before the last pitch whoever covers second leaves for the bag. */
const COVER_BEFORE = 1.7;

const finishWith = (
  draft: ScriptDraft,
  { bag, corner }: Ending,
  { caught, posts, ball }: { caught: number; posts: WarmupOptions["posts"]; ball: BallDraft },
): { armed: number; moments: WarmupMoment[] } => {
  if (!bag) return { armed: lobBack(draft, ball, { caught, posts }), moments: [] };
  const release = caught + POP_UP;
  const arrive = release + TO_SECOND;
  const cover = draft.get(bag);
  const leaves = Math.max(cover.idleFrom, caught - PITCH_SECONDS - COVER_BEFORE);
  const metres = distance(cover.where(leaves).at, BAG);
  cover.go({
    t0: leaves,
    t1: leaves + metres / 3.6 + 0.4,
    via: [BAG],
    yaw: yawToward(BAG, [0, 0]),
  });
  draft.throwTo({
    from: "C",
    to: bag,
    release,
    arrive,
    throwMotion: "catcher_throw",
    catchMotion: "field_tag",
    ball,
  });
  // Everyone turns with the ball as it goes round.
  turnTo(draft, "P", bag, { from: release, by: arrive });
  const moments: WarmupMoment[] = [
    { t: caught - PITCH_SECONDS - 1.6, until: arrive + 1.4, subject: bag, what: "throw_to_second" },
  ];
  let holder: ActorRole = bag;
  let free = arrive + AT_THE_BAG;
  if (corner) {
    turnTo(draft, corner, bag, { from: arrive - 0.4, by: free });
    draft.throwTo({
      from: bag,
      to: corner,
      release: free,
      arrive: free + 0.9,
      ball,
      gain: QUIET,
      ...EASY,
    });
    settle(draft, bag, spotOf(posts, bag), free + 0.7);
    holder = corner;
    free += 0.9 + CATCH_TO_THROW;
    turnTo(draft, "P", corner, { from: free - CATCH_TO_THROW, by: free });
  }
  draft.throwTo({
    from: holder,
    to: "P",
    release: free,
    arrive: free + AROUND,
    ball,
    gain: QUIET,
    ...EASY,
  });
  settle(draft, holder, spotOf(posts, holder), free + 0.7);
  settle(draft, "C", spotOf(posts, "C"), release + 0.8);
  return { armed: free + AROUND, moments };
};

/* ---------------------------------------------------------------- infield */

/** Metres a second along the grass, and seconds between the small hops it takes. */
const ROLL = 12.5;
const HOP = 0.34;
const LANDS_AFTER = 0.5;

/** Thrown down at the grass, then skimming along in small, dying hops. */
const alongTheGround =
  (release: number, arrive: number) =>
  (from: Vec3, to: Vec3): BallSegment[] => {
    const share = LANDS_AFTER / (arrive - release);
    const point = (k: number): Vec3 => {
      const [x, z] = [from[0] + (to[0] - from[0]) * k, from[2] + (to[2] - from[2]) * k];
      return [x, groundHeight(x, z) + BALL_RADIUS, z];
    };
    const landed = release + LANDS_AFTER;
    const hops = Math.max(2, Math.round((arrive - landed) / HOP));
    const segments: BallSegment[] = [flight(release, landed, from, point(share))];
    // Each hop is a little shorter than the last.
    const weights = Array.from({ length: hops }, (_, i) => 1 - (0.55 * i) / hops);
    const total = weights.reduce((sum, w) => sum + w, 0);
    let covered = 0;
    let t = landed;
    let at = point(share);
    weights.forEach((weight, i) => {
      covered += weight / total;
      const last = i === hops - 1;
      const next = last ? to : point(share + (1 - share) * covered);
      const end = last ? arrive : landed + (arrive - landed) * covered;
      segments.push(flight(t, end, at, next));
      t = end;
      at = next;
    });
    return segments;
  };

/** Room to leave between a ball and whoever is running past, metres. */
const CLEARANCE = 1.2;
/** And more where it leaves the hand, which can be an arm and a stride away from the thrower. */
const ARMS_LENGTH = 0.8;

/** Is nobody in the way of a low ball between two people? */
const isClear = (
  draft: ScriptDraft,
  [from, to]: readonly [ActorRole, ActorRole],
  [t0, t1]: readonly [number, number],
): boolean => {
  const [a, b] = [draft.get(from).where(t0).at, draft.get(to).where(t1).at];
  const steps = Math.ceil(distance(a, b));
  return [...draft.actors.values()].every(({ track }) => {
    const { role, visible } = track;
    if (role === from || role === to || visible[1] <= t0) return true;
    // Always right behind the catcher, who is there to stop the ball.
    if (role === "ump_plate") return true;
    return Array.from({ length: steps + 1 }, (_, i) => i / steps).every((k) => {
      const t = t0 + (t1 - t0) * k;
      if (t > visible[1]) return true;
      const here: GroundPoint = [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
      const room = CLEARANCE + ARMS_LENGTH * Math.max(0, 1 - 3 * Math.min(k, 1 - k));
      return distance(spotAt(track.path, t), here) > room;
    });
  });
};

const INFIELD: readonly DefensivePosition[] = ["3B", "SS", "2B"];

/** Seconds to hold on to the ball when someone is running through. */
const WAITS = [0, 0.6, 1.2, 2];

/**
 * First base rolls them, each infielder in turn fields one and throws across. `needed` says when
 * someone has to be free for the throw to second.
 */
const rollGrounders = (
  draft: ScriptDraft,
  {
    until,
    needed,
    posts,
  }: { until: number; needed: ReadonlyMap<ActorRole, number>; posts: WarmupOptions["posts"] },
): WarmupMoment[] => {
  const first = draft.get("1B");
  const { team } = first.track;
  const moments: WarmupMoment[] = [];
  let ball: BallDraft | null = null;
  let free = first.idleFrom + 0.4;
  const taken = new Map(INFIELD.map((role) => [role, 0]));
  /** The times of one grounder, rolled as soon as there is somebody to roll it to. */
  const plan = (role: DefensivePosition, wait: number) => {
    const metres = distance(first.where(free).at, spotOf(posts, role).at);
    const rolling = LANDS_AFTER + Math.max(6, metres - 6) / ROLL;
    const release = Math.max(free + 1.6, draft.get(role).idleFrom + TURNED_BEFORE - rolling) + wait;
    const fielded = release + rolling;
    // Up with the ball, and then the throw.
    const back = fielded + 1.45;
    return { role, release, fielded, back, arrive: back + metres / 26 };
  };
  for (;;) {
    // Whoever has had the fewest, then whoever is there first.
    const next = INFIELD.flatMap((role) => WAITS.map((wait) => plan(role, wait)))
      .filter(({ role, back }) => back + 2 < (needed.get(role) ?? Infinity))
      // The ball is put away afterwards, which takes a throw as well.
      .filter(({ arrive }) => arrive + CATCH_TO_THROW - 1.2 + TURN + PUT_AWAY <= until)
      .sort((a, b) => taken.get(a.role)! - taken.get(b.role)! || a.release - b.release)
      .find(
        ({ role, release, fielded, back, arrive }) =>
          isClear(draft, ["1B", role], [release, fielded]) &&
          isClear(draft, [role, "1B"], [back, arrive]),
      );
    if (!next) break;
    const { role, release, fielded, back, arrive } = next;
    ball ??= draft.spareBall();
    turnTo(draft, role, "1B", { from: release - 1, by: release });
    turnTo(draft, "1B", role, { from: Math.max(free, release - 2), by: release });
    draft.get(role).loop("field_ready", Math.max(release - 0.2, draft.get(role).idleFrom));
    if (!moments.length) ball.hold(free, "1B", "glove");
    draft.throwTo({
      from: "1B",
      to: role,
      release,
      arrive: fielded,
      throwMotion: "warmup_throw",
      catchMotion: "field_ground",
      path: alongTheGround(release, fielded),
      ball,
      gain: QUIET,
    });
    draft.throwTo({ from: role, to: "1B", release: back, arrive, ball, gain: QUIET, ...EASY });
    settle(draft, role, spotOf(posts, role), back + 0.7);
    moments.push({
      t: release + 0.4,
      until: arrive + 0.6,
      subject: role,
      what: "infield_grounder",
    });
    taken.set(role, taken.get(role)! + 1);
    free = arrive + CATCH_TO_THROW - 1.2;
  }
  if (!ball || team === null) return moments;
  // Onto the bench where nobody ever sits, over the rail where nobody ever leans (`PLACES` in
  // bench.ts). The two dugouts are at different angles from first base.
  const { at } = benchSpot(team, { seat: team === 1 ? -3.2 : -0.85, standing: false });
  putAway(draft, ball, { by: "1B", to: [at[0], 0.9, at[1]], release: free + TURN });
  settle(draft, "1B", spotOf(posts, "1B"), free + TURN + 0.8);
  return moments;
};

/** Seconds from the last catch until the ball leaves for the dugout, a long way round. */
const TURN = 1.8;
/** Seconds a ball takes on its way out of the picture. */
const PUT_AWAY = 1.6;

const FAREWELL = 22;

/** The ball leaves the field, over the dugout rail or the bullpen fence. */
const putAway = (
  draft: ScriptDraft,
  ball: BallDraft,
  { by, to, release }: { by: ActorRole; to: Vec3; release: number },
): void => {
  const actor = draft.get(by);
  const here = actor.where(release).at;
  const motion: MotionName = "warmup_throw";
  const lead = getMotionInfo(motion).markers.release ?? 1;
  actor.face(Math.max(release - lead - 0.8, actor.idleFrom), [to[0], to[2]]);
  actor.sync({ motion, marker: "release", at: release });
  const seconds = distance(here, [to[0], to[2]]) / FAREWELL;
  ball.hold(release - 0.4, by, "throwing");
  ball.fly(flight(release, release + seconds, actor.hand("throwing", release), to));
};

/* ---------------------------------------------------------------- outfield */

/** Metres a second along the ground of a high, easy throw. */
const LONG_TOSS = 21;

type Outfielder = "LF" | "CF" | "RF";

/**
 * Whoever is out there first throws to center, and center throws to each corner in turn. The one
 * on the bullpen side ends up with the ball, or center throws it over there.
 */
const longToss = (
  draft: ScriptDraft,
  { until, posts }: { until: number; posts: WarmupOptions["posts"] },
): WarmupMoment[] => {
  const { team } = draft.get("CF").track;
  if (team === null) return [];
  const there = (role: Outfielder): number => draft.get(role).idleFrom;
  const corners = (["LF", "RF"] as const).slice().sort((a, b) => there(a) - there(b));
  const moments: WarmupMoment[] = [];
  const [x, z] = bullpenSpot(team);
  // Well behind the fence, so it clears it on the way down.
  const pen: Vec3 = [x * 1.07, 1, z * 1.07];
  const leaving = (by: Outfielder): number =>
    distance(spotOf(posts, by).at, [pen[0], pen[2]]) / FAREWELL;

  const thrown: { from: Outfielder; to: Outfielder; release: number; arrive: number }[] = [];
  let holder: Outfielder = corners[0];
  let turn = 0;
  let free = there(holder) + 1.6;
  for (;;) {
    const next: Outfielder = holder === "CF" ? corners[turn % 2] : "CF";
    const seconds = distance(spotOf(posts, holder).at, spotOf(posts, next).at) / LONG_TOSS;
    const release = Math.max(free, there(next) + TURNED_BEFORE - seconds);
    const arrive = release + seconds;
    if (arrive + CATCH_TO_THROW + leaving(next) > until) break;
    thrown.push({ from: holder, to: next, release, arrive });
    if (holder === "CF") turn += 1;
    holder = next;
    free = arrive + CATCH_TO_THROW;
  }
  if (!thrown.length) return moments;
  const ball = draft.spareBall();
  ball.hold(there(thrown[0].from), thrown[0].from, "glove");
  for (const { from, to, release, arrive } of thrown) {
    turnTo(draft, from, to, { from: release - TURNED_BEFORE, by: arrive });
    turnTo(draft, to, from, { from: arrive - TURNED_BEFORE, by: arrive });
    const motions = { throwMotion: "warmup_throw", catchMotion: "field_catch_high" } as const;
    draft.throwTo({ from, to, release, arrive, ...motions, ball, gain: QUIET });
    if (from !== "CF") settle(draft, from, spotOf(posts, from), release + 1);
    moments.push({ t: release - 0.9, until: arrive + 0.8, subject: from, what: "long_toss" });
  }
  putAway(draft, ball, { by: holder, to: pen, release: free });
  for (const role of ["LF", "CF", "RF"] as const)
    settle(draft, role, spotOf(posts, role), role === holder ? free + 1 : free);
  return moments;
};

/* ---------------------------------------------------------------- all of it */

/** Seconds a coach needs to be clear of the pitcher's line, either side of being on it. */
const STEPS_CLEAR = 0.9;
const SHIFTS = [0, 0.5, 1, 1.5, 2];

/** Spreads the pitches over the time there is, with nobody between the mound and the plate. */
const planReleases = (
  draft: ScriptDraft,
  {
    opening,
    last,
    count,
    crossing,
  }: { opening: number; last: number; count: number } & Pick<WarmupOptions, "crossing">,
): number[] => {
  // The coaches are not on the field yet when this is planned.
  const clear = (release: number): boolean =>
    (crossing === null || Math.abs(release + PITCH_SECONDS / 2 - crossing) > STEPS_CLEAR) &&
    isClear(draft, ["P", "C"], [release, release + PITCH_SECONDS]);
  for (let n = count; n > 0; n -= 1)
    for (const later of SHIFTS)
      for (const sooner of SHIFTS) {
        const [a, b] = [opening + later, last - sooner];
        if (b - a < (n - 1) * pitchEvery()) continue;
        const releases =
          n > 1 ? Array.from({ length: n }, (_, i) => a + (i * (b - a)) / (n - 1)) : [b];
        if (releases.every(clear)) return releases;
      }
  return clear(last) ? [last] : [];
};

const inOrder = (moments: WarmupMoment[]): WarmupMoment[] => moments.sort((a, b) => a.t - b.t);

export const warmUp = (
  draft: ScriptDraft,
  { ready, posts, occupied, crossing, vary }: WarmupOptions,
): Warmups => {
  const until = ready - CLEARED_BEFORE;
  const moments = longToss(draft, { until, posts });
  const [pitcher, catcher] = [draft.get("P"), draft.get("C")];
  const lead = windupLead();
  const opening = Math.max(pitcher.idleFrom, catcher.idleFrom) + 0.4 + SET + lead;
  const armedBy = ready - armedBefore();

  const lastFor = ({ seconds, turning }: Ending): number => armedBy - turning - seconds;
  const pitchesFor = (ending: Ending): number =>
    1 + Math.floor((lastFor(ending) - opening) / pitchEvery());
  const there = (role: DefensivePosition) => draft.get(role).idleFrom;
  const fits = (ending: Ending): boolean => {
    const leaves = lastFor(ending) - COVER_BEFORE;
    const helpers = [ending.bag, ending.corner].filter((role) => role !== undefined);
    return pitchesFor(ending) > 0 && helpers.every((role) => there(role) < leaves);
  };
  const bag = vary.pick(["2B", "SS"] as const);
  const plain = fits(plainEnding) ? plainEnding : undefined;
  const thrown = occupied
    ? undefined
    : [throwDown(bag, "3B"), throwDown(bag)].find((ending) => fits(ending));
  // In a short break the throw to second can cost a pitch: some catchers skip it.
  const costs = thrown && plain && pitchesFor(plain) > pitchesFor(thrown);
  const ending = costs && vary.chance(0.4) ? plain : (thrown ?? plain);

  if (!occupied) {
    const leaves = ending ? lastFor(ending) - COVER_BEFORE : Infinity;
    const needed = new Map<ActorRole, number>();
    if (ending?.bag) needed.set(ending.bag, leaves);
    if (ending?.corner) needed.set(ending.corner, leaves);
    moments.push(...rollGrounders(draft, { until: until - 1.3, needed, posts }));
  }
  const releases = ending
    ? planReleases(draft, {
        opening,
        last: lastFor(ending),
        count: pitchesFor(ending),
        crossing,
      })
    : [];
  if (!ending || !releases.length) return { armed: 0, moments: inOrder(moments) };

  const ball = draft.spareBall();
  ball.hold(0, "P", "glove");
  let caught = 0;
  releases.forEach((release, i) => {
    caught = warmupPitch(draft, release, { posts, vary, ball });
    if (i === releases.length - 1) return;
    moments.push({ t: release - lead, until: caught + 1.5, subject: "P", what: "warmup_pitch" });
    lobBack(draft, ball, { caught, posts });
  });
  if (!ending.bag)
    moments.push({
      t: caught - PITCH_SECONDS - lead,
      until: caught + 1.5,
      subject: "P",
      what: "warmup_pitch",
    });
  const { armed, moments: finish } = finishWith(draft, ending, { caught, posts, ball });
  // From here on it is the ball the game is played with.
  ball.end(armed + 0.3);
  moments.push(...finish);
  return { armed, moments: inOrder(moments) };
};

/* ---------------------------------------------------------------- after a strikeout */

const HORN: readonly (readonly DefensivePosition[])[] = [
  ["3B", "SS", "2B"],
  ["3B", "2B", "SS"],
  ["3B", "SS"],
  ["3B", "2B"],
];
const SNAPPY = 1.35;
const HORN_SPEED = 27;

/**
 * Nobody on and one more out: the ball goes round the infield before the pitcher gets it back.
 * Returns when they have it, or null when there is no time and it should go straight back.
 */
export const roundTheHorn = (
  draft: ScriptDraft,
  { ready, posts, vary }: Omit<WarmupOptions, "occupied" | "crossing">,
): number | null => {
  const first = Math.max(1.1, draft.get("C").idleFrom + 0.8);
  const timed = (way: readonly DefensivePosition[]) => {
    const stops: ActorRole[] = ["C", ...way, "P"];
    let t = first;
    return stops.slice(1).map((to, i) => {
      const from = stops[i];
      const release = Math.max(t, draft.get(to).idleFrom + 0.4);
      const metres = distance(spotOf(posts, from).at, spotOf(posts, to).at);
      const arrive = release + metres / HORN_SPEED;
      t = arrive + SNAPPY;
      return { from, to, release, arrive };
    });
  };
  const start = vary.chance(0.5) ? 0 : 1;
  const legs = [HORN[start], ...HORN.slice(2)]
    .map(timed)
    .find((way) => way[way.length - 1].arrive < ready - armedBefore() - TURN_HOME);
  if (!legs) return null;
  draft.hold(0, "C", "throwing");
  legs.forEach(({ from, to, release, arrive }, i) => {
    const after = legs[i + 1]?.to;
    if (to === "P") turnTo(draft, "P", from, { from: release - 1.2, by: release });
    else turnTo(draft, to, from, { from: Math.max(0.3, release - 1), by: release });
    draft.throwTo({ from, to, release, arrive, gain: 0.5, ...EASY });
    if (after) turnTo(draft, to, after, { from: arrive + 0.35, by: arrive + SNAPPY });
    settle(draft, from, spotOf(posts, from), release + 0.8);
  });
  return legs[legs.length - 1].arrive;
};
