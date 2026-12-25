import type { BallPath, Track } from "@blipit/engine";
import type { DefensivePosition, GroundPoint, Vec3 } from "@blipit/scene3d/field/geometry";
import { DEFENSIVE_POSITIONS, distance, HOME, yawToward } from "@blipit/scene3d/field/geometry";
import { getMotionInfo } from "@blipit/scene3d/motion";
import type { MotionName } from "@blipit/scene3d/motion/types";
import { handsNear } from "@blipit/scene3d/renderer/ballpark/stands";
import { flight, flightPosition } from "@blipit/scene3d/timeline/ballistics";
import type { ActorRole } from "@blipit/scene3d/timeline/types";
import type { PitchEvent, RecordedPitch, RecordedStep } from "@feat/gameplay/context/playEvents";

import { callCatch, callFair } from "./calls";
import type { Bag } from "./fielding";
import { bagSpot, inFrontOf, pursue } from "./fielding";
import { follow, spotOn, type Stop, wayOf } from "./followTrack";
import { GREATNESS, greatPlayOf, isChased } from "./greatPlay";
import { REACT } from "./handling";
import type { LiveBall, Shown } from "./inPlay";
import {
  CALLS_APART,
  callsCatch,
  edgeOf,
  LOFT,
  MOVES_IN,
  pivotSpot,
  QUICK_TROT,
  roundTheBases,
} from "./inPlay";
import { keepApart } from "./keepApart";
import { cueOuts } from "./outCalls";
import type { Delivery } from "./pitchSequence";
import type { BallKey } from "./recordedBall";
import {
  battedKeys,
  dropsFrom,
  legsThrough,
  partOf,
  TICKS,
  trackedKeys,
  untilPicked,
} from "./recordedBall";
import type { ScriptDraft } from "./scriptDraft";
import { directionOf } from "./toward";
import { type BallAtBag, type OutOnBases, runAsRecorded } from "./trackRunners";

/** A ball in play that the engine recorded from start to end. */
export interface RecordedPlay extends RecordedPitch {
  path: BallPath;
  track: Track;
}

export const recordedPlayOf = ({ recorded, outcome }: PitchEvent): RecordedPlay | null =>
  outcome === "in_play" && recorded?.path && recorded.track && recorded.steps.length
    ? (recorded as RecordedPlay)
    : null;

/** A live ball as the engine recorded it: hit, or one that nobody hit and that has no `path`. */
export type LiveRecord = Pick<RecordedPitch, "steps"> & { path: BallPath | null; track: Track };

type StepOf<T extends RecordedStep["type"]> = Extract<RecordedStep, { type: T }>;

const BAGS = [0, 1, 2, 3] as const;
/** Metres from a bag at which a fielder with a throw coming counts as covering it. */
const COVERS = 2;
/** Metres under which a ball is tossed. */
const TOSS = 7;
/** Seconds between a catch at a bag and the next throw that make it one movement. */
const TURNS = 1.1;
/** Metres up from which a glove has to leave the ground, and below which it is held low. */
const LEAPS = 2.45;
const LOW = 0.95;
/** Seconds after a catch and after a throw at which someone is free to go somewhere else. */
const FREE = { catch: 0.55, throw: 0.6 };
/** Metres a second over a run after a ball: the engine's fastest get this far. */
const FULL_TILT = 8.4;
/** Metres short of the ball that a dive or a leap comes up. */
const SHORT = 0.45;

/** Metres that hands get to without a step, and seconds after the engine's catch to wait for it. */
const HANDS_REACH = 0.7;
const LETS_IT_COME = 0.14;
/** Metres a second over a run to a bag, above which the throw is caught without stopping there. */
const RUNS_ONTO = 5;
/** Seconds in which someone who caught a throw on the run comes to a stop. */
const SLOWS_DOWN = 0.7;

const HANDLED = new Set<RecordedStep["type"]>(["fielded", "misplayed", "ballOver"]);

const nearestBag = (at: GroundPoint): Bag | null =>
  BAGS.find((bag) => distance(bagSpot(bag), at) < COVERS) ?? null;

/** The movement that takes a ball where it was taken. */
const takesWith = (
  { inAir, effort }: Pick<StepOf<"fielded">, "inAir" | "effort">,
  { height, gloveSide }: { height: number; gloveSide: boolean },
): MotionName => {
  if (height > LEAPS || (effort === "leap" && height > 2)) return "field_leap";
  if (effort === "dive" && height < 1.6) return gloveSide ? "field_dive" : "field_backhand";
  if (inAir && height > LOW) return effort === "running" ? "field_catch_run" : "field_catch_high";
  if (height > LOW) return "field_catch_high";
  return gloveSide ? "field_ground" : "field_backhand";
};

/** Everyone in the field, and the ball, as the engine moved them. */
export class Defense {
  private readonly ways = new Map<DefensivePosition, Stop[]>();
  private readonly free = new Map<DefensivePosition, number>();
  private readonly roles = new Map<string, DefensivePosition>();
  private readonly batted: BallKey[];
  private readonly tracked: BallKey[];
  private holder: { role: DefensivePosition; since: number } | null = null;
  /** When the ball last left a bat, a hand or a glove. */
  private loose: number;
  private touched = false;
  first: {
    role: DefensivePosition;
    t: number;
    at: Vec3;
    caught: boolean;
    /** How it was taken; null when it came out again. */
    motion: MotionName | null;
  } | null = null;
  readonly atBags: BallAtBag[] = [];
  readonly outs: OutOnBases[] = [];

  constructor(
    private readonly live: LiveBall,
    private readonly play: LiveRecord,
    /** Where the ball was as it became live, and whether the catcher had it. */
    { from, held = false }: { from: Vec3; held?: boolean },
  ) {
    const { draft, contactAt } = live;
    for (const role of DEFENSIVE_POSITIONS) {
      const { playerId } = draft.get(role).track;
      this.ways.set(role, wayOf(play.track, playerId, contactAt));
      this.free.set(role, contactAt + REACT);
      if (playerId) this.roles.set(playerId, role);
    }
    this.tracked = trackedKeys(play.track, contactAt);
    this.batted = play.path
      ? battedKeys(play.path, { t0: contactAt, from })
      : dropsFrom(this.tracked, from);
    this.loose = contactAt;
    if (!held) return;
    this.touched = true;
    this.holder = { role: "C", since: contactAt };
  }

  private clock(tick: number): number {
    return this.live.contactAt + tick / TICKS;
  }

  private wayFor(role: DefensivePosition): Stop[] {
    return this.ways.get(role)!;
  }

  /** Every spot the ball was seen at since it was last touched, and before. */
  private whole(): BallKey[] {
    return this.touched ? this.tracked : this.batted;
  }

  /** The ball on its own from when it was last touched until `t`, when it may be picked up. */
  private flies(t: number, picked = true): Vec3 {
    const rolls = this.touched || !this.play.path;
    const keys = partOf(
      rolls && picked ? untilPicked(this.whole(), { since: this.loose, t }) : this.whole(),
      this.loose,
      t,
    );
    // From where it was last seen, and not from where the engine has the middle of the player.
    if (this.touched) keys[0].at = this.lastSeen;
    this.live.draft.fly(...legsThrough(keys));
    return keys[keys.length - 1].at;
  }

  /** The play was over before anybody had it. */
  private fliesOut(): void {
    const last = this.tracked[this.tracked.length - 1].t;
    this.flies(Math.max(last, this.loose) + 0.02, false);
  }

  private lastSeen: Vec3 = [0, 1, 0];

  /**
   * On a bullet the engine's fielder gets to a spot that our body has no time to reach. The ball
   * comes on to them, a few hundredths of a second later.
   */
  private meets(role: DefensivePosition, tick: number): number {
    const t = this.clock(tick);
    if (this.touched) return t;
    const from = this.free.get(role)!;
    const here = this.live.draft.get(role).setsOffFrom(from).at;
    const lead = getMotionInfo("field_ground").markers.catch ?? 0.5;
    const steps = Math.max(0, t - lead - from - 0.2) * FULL_TILT;
    const off = (when: number): number => {
      const [, { at }] = partOf(this.batted, when, when);
      return Math.max(HANDS_REACH + steps, distance([at[0], at[2]], here));
    };
    let best = t;
    for (let when = t; when <= t + LETS_IT_COME; when += 0.01)
      if (off(when) < off(best) - 0.01) best = when;
    return best;
  }

  /** Somebody gets to a ball that nobody threw. */
  private take(role: DefensivePosition, step: StepOf<"fielded" | "misplayed">): void {
    const { draft } = this.live;
    const actor = draft.get(role);
    const t = this.meets(role, step.tick);
    const at = this.flies(t);
    const way = this.wayFor(role);
    const stands = spotOn(way, t);
    const inAir = step.type === "fielded" ? step.inAir : !this.touched && this.inAirAt(t);
    const yaw = yawToward(stands, HOME);
    const [dx, dz] = [at[0] - stands[0], at[2] - stands[1]];
    // Their left as they face the plate, where a right-hander wears the glove.
    const left = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    const gloveSide = actor.track.throws === "R" ? left > -0.4 : left < 0.4;
    const usual = takesWith({ inAir, effort: step.effort }, { height: at[1], gloveSide });
    // Whoever drops it stops for it instead of running on.
    const drops = usual === "field_catch_run" && step.type === "misplayed";
    const motion = drops ? "field_catch_high" : usual;
    const there = way.find(({ at: spot, t: when }) => when >= t || distance(spot, stands) < 0.5)!.t;
    pursue(draft, role, { t0: this.free.get(role)!, t, at, motion, there, pace: FULL_TILT });
    const secured = step.type === "fielded";
    this.first ??= { role, t, at, caught: inAir && secured, motion: secured ? motion : null };
    this.touched = true;
    this.lastSeen = at;
    const info = getMotionInfo(motion);
    const rest = info.duration - (info.markers.catch ?? 0);
    this.free.set(role, t + (motion === "field_dive" ? rest : FREE.catch));
    if (step.type === "misplayed") {
      this.loose = t;
      draft.sound(t, "glove_catch", at, 0.35);
      return;
    }
    draft.hold(t, role, "glove");
    draft.sound(t, "glove_catch", at, 0.75);
    this.holder = { role, since: t };
  }

  private inAirAt(t: number): boolean {
    return this.play.path !== null && t < this.clock(this.play.path.lands);
  }

  /** A dive or a leap that comes up empty. */
  private miss(role: DefensivePosition, t: number, how: "dive" | "leap"): void {
    const { draft } = this.live;
    const way = this.wayFor(role);
    const close = partOf(this.whole(), t - 0.6, t)
      .map((key) => ({ ...key, far: distance([key.at[0], key.at[2]], spotOn(way, key.t)) }))
      .sort((a, b) => a.far - b.far)[0];
    if (close.far > 4) return;
    const motion = how === "leap" ? "field_leap" : "field_dive";
    const actor = draft.get(role);
    const stands = spotOn(way, close.t);
    const yaw = yawToward(stands, HOME);
    const lead = getMotionInfo(motion).markers.catch ?? 0.5;
    const target = actor.spotFor(motion, "catch", close.at, yaw);
    const from = this.free.get(role)!;
    const metres = distance(actor.setsOffFrom(from).at, target);
    const k = Math.max(0, 1 - SHORT / Math.max(SHORT, metres));
    const here = actor.setsOffFrom(from).at;
    const spot: GroundPoint = [
      here[0] + (target[0] - here[0]) * k,
      here[1] + (target[1] - here[1]) * k,
    ];
    const t1 = close.t - lead;
    if (t1 <= from + 0.1 || (metres * k) / (t1 - from) > 8) return;
    actor.go({ t0: from, t1, via: [spot], carry: true });
    actor.settleFacing(t1, yaw, 0.3);
    this.free.set(role, actor.sync({ motion, marker: "catch", at: close.t }));
  }

  /** What becomes of a throw: who has it next, or that it got away. */
  private throwFrom(step: StepOf<"threw">, rest: RecordedStep[]): void {
    const { draft } = this.live;
    const from = this.roles.get(step.by);
    if (!from) return;
    const release = this.clock(step.tick);
    const next = rest.find(
      (one): one is StepOf<"fielded" | "misplayed"> =>
        one.type === "fielded" || one.type === "misplayed",
    );
    this.holder = null;
    this.loose = release;
    const to = next && this.roles.get(next.by);
    const wild = next?.type === "misplayed" && next.how === "throw";
    if (!next || !to || wild || to === from) {
      const target = typeof step.to === "number" ? bagSpot((step.to - 1) as Bag) : HOME;
      const thrower = draft.get(from);
      const turning = this.pivots?.role === from ? this.pivots : null;
      this.pivots = null;
      if (turning) {
        // The turn at the bag throws it.
        const leaves = Math.max(release, turning.release);
        draft.passToHand(from, leaves);
        this.loose = leaves;
        this.lastSeen = thrower.hand("throwing", leaves);
        this.free.set(from, leaves + FREE.throw);
        if (!next) this.fliesOut();
        return;
      }
      thrower.halt(release - 0.6);
      thrower.face(release - 0.6, yawToward(thrower.where(release - 0.6).at, target), 0.3);
      thrower.sync({ motion: this.throwsWith(from), marker: "release", at: release });
      draft.passToHand(from, release);
      this.lastSeen = thrower.hand("throwing", release);
      this.free.set(from, release + FREE.throw);
      if (!next) this.fliesOut();
      return;
    }
    this.receive({ from, to, release, step, next, rest });
  }

  /** Out of the crouch, a catcher who has the pitch comes up throwing. */
  private throwsWith(role: DefensivePosition): MotionName {
    return role === "C" && !this.play.path && !this.first ? "catcher_throw" : "field_throw";
  }

  private receive({
    from,
    to,
    release,
    step,
    next,
    rest,
  }: {
    from: DefensivePosition;
    to: DefensivePosition;
    release: number;
    step: StepOf<"threw">;
    next: StepOf<"fielded" | "misplayed">;
    rest: RecordedStep[];
  }): void {
    const { draft } = this.live;
    const arrive = this.clock(next.tick);
    const catcher = draft.get(to);
    const way = this.wayFor(to);
    const engineSpot = spotOn(way, arrive);
    const bag = typeof step.to === "number" ? ((step.to - 1) as Bag) : nearestBag(engineSpot);
    const covers = bag !== null && distance(bagSpot(bag), engineSpot) < COVERS;
    const later = rest.slice(rest.indexOf(next) + 1);
    const throwsOn = later.find(
      (one): one is StepOf<"threw"> => one.type === "threw" && one.by === next.by,
    );
    const onward =
      covers && typeof throwsOn?.to === "number" ? bagSpot((throwsOn.to - 1) as Bag) : undefined;
    const turns = onward !== undefined && this.clock(throwsOn!.tick) - arrive < TURNS;
    const tagged = later.some(
      (one) =>
        one.type === "out" && one.out.how === "tag" && this.clock(one.out.tick) - arrive < 0.8,
    );
    const thrownFrom = draft.get(from).where(release).at;
    const spot = turns
      ? pivotSpot(catcher, { bag: bag!, from: thrownFrom, onward: onward! })
      : covers
        ? inFrontOf(bag!)
        : engineSpot;
    const near = distance(thrownFrom, spot) < TOSS;
    const catchMotion: MotionName = turns
      ? "field_pivot"
      : covers && tagged
        ? "field_tag"
        : covers && bag === 0
          ? "field_stretch_first"
          : "field_catch_high";
    const lead = getMotionInfo(catchMotion).markers.catch ?? 0.5;
    const starts = this.free.get(to)!;
    const until = arrive - lead - 0.05;
    const metres = distance(catcher.setsOffFrom(starts).at, spot);
    // Late back to the bag, such as a first baseman who threw to second himself.
    const onTheRun =
      covers && !turns && !tagged && metres > 2 && metres > (until - starts) * RUNS_ONTO;
    if (onTheRun) {
      catcher.go({ t0: starts, t1: arrive, via: [spot], carry: true, gait: "run" });
      catcher.coast(arrive, SLOWS_DOWN);
      catcher.sync({ motion: "field_catch_run", marker: "catch", at: arrive, then: "jog" });
      catcher.loop("stand", arrive + SLOWS_DOWN);
    } else {
      const yaw = yawToward(spot, thrownFrom);
      follow(catcher, way, { from: starts, until, spot, yaw, then: "field_ready" });
    }
    const pivoting = this.pivots?.role === from ? this.pivots : null;
    const leaves = pivoting
      ? Math.min(Math.max(release, pivoting.release), arrive - 0.25)
      : Math.min(release, arrive - 0.15);
    const target = draft.throwTo({
      stillComing: true,
      from,
      to,
      release: leaves,
      arrive,
      throwMotion: pivoting ? null : near ? "field_toss" : this.throwsWith(from),
      catchMotion: onTheRun ? null : catchMotion,
      onward: turns ? onward : undefined,
    });
    const { catch: takes = 0, release: lets = 0 } = getMotionInfo("field_pivot").markers;
    this.pivots = turns ? { role: to, release: arrive + lets - takes } : null;
    this.free.set(from, leaves + FREE.throw);
    const busy = turns ? lets - takes + FREE.throw : onTheRun ? SLOWS_DOWN : FREE.catch;
    this.free.set(to, arrive + busy);
    if (tagged && covers) {
      const { touch = 0.68, catch: gets = 0.36 } = getMotionInfo("field_tag").markers;
      const [x, z] = edgeOf(bag!);
      catcher.reach("glove", arrive + touch - gets, [x, 0.25, z], 0.3);
      this.free.set(to, arrive + 1.1);
    }
    this.lastSeen = target;
    if (next.type === "misplayed") this.loose = arrive;
    else this.holder = { role: to, since: arrive };
    this.taken = next;
    if (covers) this.atBags.push({ bag: bag!, t: arrive });
  }

  /** A turn at a bag in progress: the ball leaves in the same movement. */
  private pivots: { role: DefensivePosition; release: number } | null = null;
  /** The step that a throw already told. */
  private taken: RecordedStep | null = null;

  /** An out on the bases, and whoever had to carry the ball there. */
  private retire({ out }: StepOf<"out">): void {
    if (out.how === "strikeout" || out.how === "caught" || out.how === "infieldFly") return;
    const t = this.clock(out.tick);
    this.outs.push({ id: out.id, t, how: out.how, bag: out.at && ((out.at - 1) as Bag) });
    const { holder } = this;
    if (!holder || t - holder.since < 0.3) return;
    const { draft } = this.live;
    const actor = draft.get(holder.role);
    const spot = out.at ? edgeOf((out.at - 1) as Bag) : spotOn(this.wayFor(holder.role), t);
    const from = this.free.get(holder.role)!;
    const metres = distance(actor.setsOffFrom(from).at, spot);
    if (metres > 0.4 && t > from + 0.15)
      actor.go({ t0: from, t1: Math.max(t, from + metres / 8), via: [spot] });
    this.free.set(holder.role, Math.max(t + 0.1, from));
    if (out.at) this.atBags.push({ bag: (out.at - 1) as Bag, t });
  }

  /** For a bunt they come in as soon as the bat is held out. */
  private comeIn(): void {
    const { draft, contactAt } = this.live;
    for (const role of DEFENSIVE_POSITIONS) {
      const [first] = this.wayFor(role);
      const actor = draft.get(role);
      const metres = first ? distance(actor.where(contactAt).at, first.at) : 0;
      if (role === "P" || role === "C" || metres < 1.5) continue;
      const t0 = contactAt + REACT - metres / 5 - 0.4;
      actor.go({ t0, t1: contactAt + REACT, via: [first.at], carry: true });
    }
  }

  /** Everything the defense did, in order. */
  run(): void {
    const { steps } = this.play;
    if (this.live.event.contact === "bunt") this.comeIn();
    steps.forEach((step, i) => {
      if (step === this.taken) return;
      if (step.type === "out") return this.retire(step);
      if (step.type === "threw") return this.throwFrom(step, steps.slice(i + 1));
      if (step.type === "touched" || step.type === "ballOver") return;
      const role = this.roles.get(step.by);
      if (!role) return;
      if (step.type === "missed") return this.miss(role, this.clock(step.tick), step.how);
      // A throw that got away is told by where the ball goes.
      if (step.type === "misplayed" && step.how === "throw") return;
      this.take(role, step);
    });
  }

  /** A ball that leaves the park, over the wall or on a bounce. Returns when it was gone. */
  leaves(tick: number): number {
    const { draft, contactAt } = this.live;
    const gone = this.clock(tick);
    const flies = legsThrough(this.batted);
    for (const [i, leg] of flies.entries()) {
      for (let t = Math.max(leg.t0, gone); t < leg.t1; t += 0.02) {
        const at = flightPosition(leg, t);
        const seat = handsNear(at[0], at[2]);
        if (!seat || at[1] > seat[1]) continue;
        draft.fly(...flies.slice(0, i), { ...leg, t1: t, to: seat });
        draft.dead(t, seat);
        return gone;
      }
    }
    // Down behind the wall, where nobody sits.
    const last = flies[flies.length - 1];
    const below: Vec3 = [last.to[0], -1.5, last.to[2]];
    draft.fly(...flies, flight(last.t1, last.t1 + 0.4, last.to, below));
    draft.dead(last.t1 + 0.4, below);
    return Math.max(gone, contactAt);
  }

  /** Everybody goes on where the engine sent them once their own part is played. */
  goOn(): void {
    for (const role of DEFENSIVE_POSITIONS)
      follow(this.live.draft.get(role), this.wayFor(role), { from: this.free.get(role)! });
  }
}

/** Everything from contact to the ball being dead, as the engine recorded it. */
export const playAsRecorded = (
  draft: ScriptDraft,
  event: PitchEvent,
  {
    play,
    delivery,
    vary,
    stage,
    pacing,
  }: { play: RecordedPlay; delivery: Delivery; pacing: Shown } & Pick<LiveBall, "vary" | "stage">,
): number => {
  const contactAt = delivery.cross;
  const live: LiveBall = { draft, event, contactAt, vary, stage, pacing };
  const batter = draft.get("batter");
  const pull = batter.where(contactAt).at[0] < 0 ? -1 : 1;
  const angle = ((play.launch?.spray ?? 0) * Math.PI) / 180;
  batter.aimSwing(contactAt, {
    pull: (angle * pull) / (Math.PI / 5),
    loft: LOFT[event.contact ?? "bunt"] ?? 0,
  });
  const weak = event.contact === "weak_grounder" || event.contact === "pop_up";
  const sound = event.contact === "bunt" ? "bat_bunt" : weak ? "bat_weak" : "bat_solid";
  draft.sound(contactAt, sound, delivery.crossing, 1);

  const spots = new Map(
    DEFENSIVE_POSITIONS.map((role) => [role, draft.get(role).where(contactAt).at] as const),
  );
  const landing = play.path.points.find(([tick]) => tick >= play.path.lands);
  const lands: GroundPoint | null = landing ? [landing[1], landing[3]] : null;
  const chasedBy = (fielder: DefensivePosition) =>
    isChased(event, { fielder, lands }, spots.get(fielder)!);

  const defense = new Defense(live, play, { from: delivery.crossing });
  // Off a glove first, it is told like any other ball.
  const [handled] = play.steps.filter(({ type }) => HANDLED.has(type));
  const left = handled?.type === "ballOver" ? handled : null;
  const start = Math.max(0, delivery.release - 1);
  if (left) {
    const gone = defense.leaves(left.tick);
    defense.goOn();
    const wall = [play.path.points.find(([tick]) => tick >= left.tick) ?? play.path.points.at(-1)!];
    const under: GroundPoint = [wall[0][1], wall[0][3]];
    const fielder = (["LF", "CF", "RF"] as const)
      .map((role) => ({ role, far: distance(draft.get(role).where(gone).at, under) }))
      .sort((a, b) => a.far - b.far)[0].role;
    draft.hit = { toward: directionOf(angle), fielder, chased: chasedBy(fielder), great: null };
    if (event.result === "homerun") {
      draft.revealAt = gone;
      draft.highlight = [start, gone + 1.5];
      const over: Vec3 = [wall[0][1], wall[0][2], wall[0][3]];
      const segments = [flight(contactAt, gone, delivery.crossing, over)];
      const home = roundTheBases({ ...live, plan: { segments, fielder, clears: gone } });
      return pacing === "fast" ? Math.min(home, gone + QUICK_TROT) : home;
    }
  } else defense.run();

  const { first } = defense;
  if (first) {
    const { role: fielder, at, motion } = first;
    const fielded = motion && { at, motion };
    const great = greatPlayOf(event, { fielder, fielded }, spots.get(fielder)!);
    draft.hit = { toward: directionOf(angle), fielder, chased: chasedBy(fielder), great };
    if (great) draft.significance = Math.max(draft.significance, GREATNESS[great]);
  }
  if (first?.caught)
    callCatch(draft, first.role, {
      t: first.t + 0.5,
      from: contactAt + MOVES_IN,
      at: [first.at[0], first.at[2]],
    });
  else if (first?.role.endsWith("F") !== false)
    callFair(draft, { angle, contactAt, landsAt: contactAt + play.path.lands / TICKS });

  const { settledAt, wonAt } = runAsRecorded(live, {
    play,
    caughtAt: first?.caught ? first.t : null,
    byInfield: first !== null && !first.role.endsWith("F"),
    atBags: defense.atBags,
    outs: defense.outs,
    earliest: delivery.release - 0.4,
  });
  defense.goOn();
  // The party at the plate waits for whoever ran all the way round.
  if (event.result === "homerun") draft.plateAt = settledAt;
  draft.revealAt = Math.max(settledAt, first?.caught ? first.t + 0.15 : 0);
  if (event.outs === 0 && wonAt !== null) draft.revealAt = Math.min(draft.revealAt, wonAt + 0.1);
  // The catch is called when it is made, and the runner when he gets there.
  if (first?.caught && callsCatch(event) && draft.revealAt - first.t > CALLS_APART)
    draft.cue({ t: first.t + 0.15, kind: "booth", beat: "caught" });
  cueOuts(draft, event, { outsAt: defense.outs.map(({ t }) => t), pacing });
  draft.highlight = [start, draft.revealAt + 1.2];
  const lastCatch = Math.max(
    ...draft.ball.map((b, i) => (b.kind === "held" && i ? b.t0 : 0)),
    first?.t ?? 0,
  );
  const over = Math.max(draft.revealAt + 1, lastCatch + 0.6, draft.call?.until ?? 0);
  const still = new Set<ActorRole>(DEFENSIVE_POSITIONS.filter((role) => role !== first?.role));
  keepApart(draft.actors.values(), {
    since: contactAt,
    until: over,
    movable: (role) => still.has(role),
  });
  return over;
};
