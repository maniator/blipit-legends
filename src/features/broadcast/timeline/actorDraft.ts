import type { GroundPoint, Vec3 } from "@blipit/scene3d/field/geometry";
import { distance, yawToward } from "@blipit/scene3d/field/geometry";
import { groundHeight } from "@blipit/scene3d/field/ground";
import type { IdleKind } from "@blipit/scene3d/motion";
import {
  ballPoint,
  getMotionExit,
  getMotionInfo,
  getMotionPoint,
  planIdle,
  turnSeconds,
} from "@blipit/scene3d/motion";
import type { Physique } from "@blipit/scene3d/motion/physique";
import type { MotionMarker, MotionName, MotionParams } from "@blipit/scene3d/motion/types";
import { personOf, styleOf } from "@blipit/scene3d/timeline/cosmetic";
import type { ActorFrame, HandKind } from "@blipit/scene3d/timeline/sampling";
import {
  bodyAt,
  handPoint,
  isLocomotion,
  sampleActor,
  sampleRoot,
  turnBy,
} from "@blipit/scene3d/timeline/sampling";
import type {
  ActorRole,
  ActorSegment,
  ActorTrack,
  ReachConstraint,
} from "@blipit/scene3d/timeline/types";

import { offsetBy, travel } from "./route";

export const FOREVER = 1e6;
/** Everybody shakes with the right hand, whichever one he throws with. */
const RIGHT_HANDED: ReadonlySet<MotionName> = new Set(["handshake", "walk_greet"]);
const ORIGIN: Vec3 = [0, 0, 0];

export interface Placement {
  at: GroundPoint;
  yaw: number;
}

export interface ActorOptions extends Placement {
  role: ActorRole;
  team: 0 | 1 | null;
  playerId: string | null;
  /** Batting side for batters, throwing hand for everyone else. */
  side: "L" | "R";
  throws?: "L" | "R";
  equipment: ActorTrack["equipment"];
  idle: MotionName;
}

interface MarkedMotion {
  motion: MotionName;
  marker: MotionMarker;
  at: number;
  then?: MotionName;
  target?: Vec3;
  /** Straight out of a run, with its speed. */
  running?: boolean;
  /** Out of the way of a batter on the throwing side. */
  clear?: boolean;
  /** Radians to the left between where the ball comes from and where it goes. */
  turn?: number;
}

interface Move {
  t0: number;
  t1: number;
  via: GroundPoint[];
  /** Facing after arrival. */
  yaw?: number;
  then?: MotionName;
  from?: number;
  carry?: boolean;
  /** Where the way came from and where it goes on to, so two moves in a row make one curve. */
  behind?: GroundPoint;
  onward?: GroundPoint;
  /** Seconds to turn into the way ahead; someone chasing a ball opens up in one step. */
  turnIn?: number;
  /** Take the facing on arrival at once, for a motion whose own first step does the turning. */
  square?: boolean;
  /** Eyes on this on the way. */
  watch?: GroundPoint;
  /** Puts a foot on the bag on the way over it. */
  tags?: true;
  /** Force a gait instead of choosing one from the speed. */
  gait?: MotionName;
}

/** Metres between glove and hand at which a ball passes unseen. */
const TOGETHER = 0.1;

/** With time to spare, people first turn round, radians, and then set off. */
const TURN_FIRST = 1.7;
/** Metres a second and seconds: with faster or shorter than this left, there is no time for that. */
const HURRY = 5;
const LEISURE = 1.5;

/** Fastest that is still a walk, metres a second. */
const WALKING = 2.3;
const gaitFor = (speed: number): MotionName =>
  speed < WALKING ? "walk" : speed < 5 ? "jog" : "run";

/** Mutable builder for one actor. Later calls interrupt earlier ones from their start time on. */
export class ActorDraft {
  readonly track: ActorTrack;
  /** Which way round their movements are played: a left-hander's are mirrored. */
  readonly side: "L" | "R";
  /**
   * The displacement-carrying motion most recently planned, and until when it plays. That is
   * before its end once something interrupts it, and an earlier interruption may still follow.
   */
  private carrying: { t0: number; end: number; turns: number; until: number } | null = null;

  private isCarried(t: number): boolean {
    return this.carrying !== null && t > this.carrying.t0 && t < this.carrying.until;
  }

  constructor(options: ActorOptions, physique: Physique) {
    this.side = options.side;
    this.track = {
      role: options.role,
      team: options.team,
      playerId: options.playerId,
      physique,
      throws: options.throws ?? options.side,
      path: [{ t: 0, at: options.at, yaw: options.yaw }],
      segments: [],
      reaches: [],
      equipment: { ...options.equipment },
      visible: [0, FOREVER],
    };
    this.loop(options.idle, 0);
  }

  get scale(): number {
    return this.track.physique.height;
  }

  /** Travel tables are cached per track object, so sampling mid-build needs a new one. */
  private fresh(): ActorTrack {
    return { ...this.track };
  }

  where(t: number): Placement {
    const { at, yaw } = sampleRoot(this.fresh(), t);
    return { at, yaw };
  }

  /** Where a motion with its own displacement has taken the body by `t`, or null outside one. */
  private carriedTo(t: number): Placement | null {
    if (!this.carrying || !this.isCarried(t)) return null;
    const { t0, end, turns } = this.carrying;
    const { at, yaw } = this.where(t);
    const { pelvis } = bodyAt(this.fresh(), t);
    return {
      at: offsetBy(at, yaw, pelvis[0] * this.scale, pelvis[2] * this.scale),
      yaw: yaw + (turns * (t - t0)) / (end - t0),
    };
  }

  /** Where they set off from when interrupted at `t`, such as a pitcher in the follow-through. */
  setsOffFrom(t: number): Placement {
    return this.carriedTo(t) ?? this.where(t);
  }

  /** Metres a second. */
  speedAt(t: number): number {
    return sampleRoot(this.fresh(), t).speed;
  }

  /** When the journey planned so far ends. */
  get arrival(): number {
    return this.track.path[this.track.path.length - 1].t;
  }

  /** When the last movement planned so far gives way to waiting. */
  get idleFrom(): number {
    return this.track.segments[this.track.segments.length - 1].t0;
  }

  /** Root and pose at a moment, for lining props up with the body. */
  frame(t: number): ActorFrame {
    return sampleActor(this.fresh(), t);
  }

  /**
   * Drops everything planned from `t` on and pins the actor where they are. Interrupting a
   * motion that carries its own displacement moves the root under the body first.
   */
  private cut(t: number): Placement {
    const carried = this.carriedTo(t);
    if (carried && this.carrying) {
      const { until } = this.carrying;
      this.track.path = this.track.path.filter((k) => k.t < until);
      this.carrying = { ...this.carrying, until: t };
      // Two keys at one instant: the path jumps, the body does not.
      this.track.path = [
        ...this.track.path.filter((k) => k.t < t),
        { t, ...this.where(t) },
        { t, ...carried },
      ];
      this.loop("stand", t);
      return carried;
    }
    const here = this.where(t);
    const kept = this.track.path.filter((k) => k.t < t);
    // Keep a jump that happens exactly now, or the path would slide across it instead.
    const arriving = this.where(t - 1e-6);
    const jumped = distance(arriving.at, here.at) > 0.01;
    this.track.path = [...kept, ...(jumped ? [{ t, ...arriving }] : []), { t, ...here }];
    return here;
  }

  private params(motion: MotionName, target?: Vec3): MotionParams {
    const side = RIGHT_HANDED.has(motion) ? "R" : this.side;
    const params: MotionParams = { side, style: styleOf(personOf(this.track)) };
    return target ? { ...params, target } : params;
  }

  private push(motion: MotionName, t0: number, t1: number, offset: number, target?: Vec3): void {
    const kept = this.track.segments.filter((s) => s.t0 < t0);
    if (kept.length) kept[kept.length - 1] = { ...kept[kept.length - 1], t1: t0 };
    const params = motion.startsWith("rail_")
      ? { ...this.params(motion, target), height: this.scale }
      : this.params(motion, target);
    this.track.segments = [...kept, { t0, t1, motion, offset, params }];
  }

  /** Adds to what the motion planned last is played with. */
  private adjust(more: Partial<MotionParams>): void {
    const { segments } = this.track;
    const last = segments[segments.length - 1];
    last.params = { ...last.params, ...more };
  }

  loop(motion: MotionName, t: number, watch?: GroundPoint): void {
    this.push(motion, t, FOREVER, styleOf(personOf(this.track)) * 2);
    if (watch) this.track.segments[this.track.segments.length - 1].watch = watch;
  }

  /** A motion with its own displacement hands the path over to where the body ended up. */
  private finish(
    motion: MotionName,
    { t0, end }: { t0: number; end: number },
    then: MotionName,
  ): void {
    const [{ params }] = this.track.segments.slice(-1);
    if (!isLocomotion(motion)) {
      const here = this.cut(end);
      const exit = getMotionExit(motion, params);
      this.track.path.push({
        t: end,
        at: offsetBy(here.at, here.yaw, exit.x * this.scale, exit.z * this.scale),
        yaw: here.yaw + exit.yaw,
      });
      const travels = Math.hypot(exit.x, exit.z) > 0.25 || Math.abs(exit.yaw) > 0.2;
      this.carrying = travels ? { t0, end, turns: exit.yaw, until: end } : null;
    }
    this.loop(then, end);
  }

  private interrupt(t: number): void {
    if (this.isCarried(t)) this.cut(t);
  }

  /** Shapes the swing in progress at `t` once it is known where the ball goes. */
  aimSwing(t: number, aim: MotionParams["aim"]): void {
    this.track.segments = this.track.segments.map((s) =>
      s.motion === "bat_swing" && s.t0 <= t && t < s.t1
        ? { ...s, params: { ...s.params, aim } }
        : s,
    );
  }

  /** Plays a motion so that its marker falls exactly at `at`. Returns when it ends. */
  sync({ motion, marker, at, then = "stand", target, running, clear, turn }: MarkedMotion): number {
    const info = getMotionInfo(motion, this.params(motion));
    const lead = info.markers[marker] ?? info.duration / 2;
    const t0 = Math.max(0, at - lead);
    const end = at - lead + info.duration;
    this.interrupt(t0);
    this.push(motion, t0, end, t0 - (at - lead), target);
    if (running || clear || turn) this.adjust({ running, clear, turn });
    this.finish(motion, { t0, end }, then);
    return end;
  }

  lasts(motion: MotionName): number {
    return getMotionInfo(motion, this.params(motion)).duration;
  }

  /** Small things people do while they wait, from `from` until `until`, then the resting pose. */
  idle(kind: IdleKind, seed: string, { from, until }: { from: number; until: number }): void {
    const [first] = this.track.segments.filter((s) => s.t0 <= from).slice(-1);
    const entries = planIdle(
      kind,
      `${this.track.playerId ?? this.track.role}:${seed}`,
      from,
      until,
    );
    for (const { motion, t0, t1, offset, style } of entries) {
      this.push(motion, t0, t1, offset);
      this.adjust({ style });
    }
    this.loop(first?.motion ?? "stand", until);
  }

  /** Plays every recording left for right. */
  get mirrored(): boolean {
    return this.side === "L";
  }

  /** Plays a recording on the spot, chosen by `style`, cut short at `until`. */
  act(
    motion: MotionName,
    t: number,
    { style, until, then }: { style: number; until: number; then: MotionName },
  ): void {
    const { duration } = getMotionInfo(motion, { style });
    const from = Math.max(0, t);
    this.push(motion, from, Math.min(until, t + duration), from - t);
    const { segments } = this.track;
    const last = segments[segments.length - 1];
    last.params = { ...last.params, style };
    if (last.t1 < FOREVER) this.loop(then, last.t1);
  }

  /** Plays a motion once, or its first `longest` seconds. Returns when it ends. */
  play(motion: MotionName, t: number, then: MotionName = "stand", longest = Infinity): number {
    const end = t + Math.min(longest, this.lasts(motion));
    this.interrupt(t);
    this.push(motion, t, end, 0);
    this.finish(motion, { t0: t, end }, then);
    return end;
  }

  /**
   * On their feet by `t`, if they would be crouching behind the plate then: as late as they can
   * without hurrying, and never before the crouch planned last begins.
   */
  upBy(t: number): void {
    const last = this.track.segments[this.track.segments.length - 1];
    if (last.motion !== "catcher_crouch" || last.t0 >= t) return;
    this.play("catcher_rise_ball", Math.max(last.t0, t - this.lasts("catcher_rise_ball")), "stand");
  }

  /** The soonest this motion's marker can come if they have to get up from a crouch first. */
  soonestStanding(motion: MotionName, marker: MotionMarker): number {
    const { motion: doing, t0 } = this.track.segments[this.track.segments.length - 1];
    if (doing !== "catcher_crouch") return 0;
    const { markers } = getMotionInfo(motion, this.params(motion));
    return t0 + this.lasts("catcher_rise_ball") + (markers[marker] ?? 0);
  }

  /** Where to stand, facing `yaw`, so that this motion's marker lands on a world point. */
  spotFor(
    motion: MotionName,
    marker: MotionMarker,
    point: Vec3,
    yaw: number,
    target?: Vec3,
  ): GroundPoint {
    const p = getMotionPoint(motion, marker, this.params(motion, target)) ?? ORIGIN;
    return offsetBy([point[0], point[2]], yaw, -p[0] * this.scale, -p[2] * this.scale);
  }

  /** World position of a motion's marker when played from `placement`. */
  markerPoint(
    motion: MotionName,
    marker: MotionMarker,
    { at, yaw }: Placement,
    target?: Vec3,
  ): Vec3 {
    const p = getMotionPoint(motion, marker, this.params(motion, target)) ?? ORIGIN;
    const [x, z] = offsetBy(at, yaw, p[0] * this.scale, p[2] * this.scale);
    return [x, groundHeight(...at) + p[1] * this.scale, z];
  }

  /** Whoever is on the move slows down to a stand by `t` instead of stopping dead. */
  halt(t: number): void {
    // Someone at full speed takes longer over it.
    const seconds = Math.max(0.6, sampleRoot(this.fresh(), t - 0.8).speed / 6);
    // One run may be made of several movements: a catch on the way, then the last strides.
    const doing = this.track.segments
      .filter((s) => s.t0 < t)
      .reduce<ActorSegment | null>(
        (run, s) => (run && isLocomotion(run.motion) && isLocomotion(s.motion) ? run : s),
        null,
      );
    // Not before the ball is in the glove, or it would arrive ahead of whoever catches it.
    const caught = Math.max(0, ...this.track.reaches.filter((r) => r.t < t).map((r) => r.t));
    const from = Math.max(t - seconds, doing?.t0 ?? 0, caught);
    const before = this.fresh();
    if (t - from < 0.1 || sampleRoot(before, t - 1e-3).speed < 0.5) return;
    this.cut(t);
    // Ground covered at first as fast as before, then ever slower.
    const steps = Math.ceil((t - from) / 0.05);
    const slower = Array.from({ length: steps }, (_, i) => {
      const share = (i + 1) / steps;
      const { at, yaw } = sampleRoot(before, from + (t - from) * (share - share ** 2 / 2));
      return { t: from + (t - from) * share, at, yaw };
    });
    const start = { t: from, ...this.where(from) };
    this.track.path = [...this.track.path.filter((k) => k.t < from), start, ...slower];
    this.loop("stand", t);
  }

  /** Runs on the way they face from `t`, ever slower, and comes to a stand after `seconds`. */
  coast(t: number, seconds: number): void {
    const { speed } = sampleRoot(this.fresh(), t - 1e-3);
    const { at, yaw } = this.cut(t);
    const steps = Math.ceil(seconds / 0.05);
    for (let i = 1; i <= steps; i++) {
      const s = (seconds * i) / steps;
      const metres = speed * (s - (s * s) / (2 * seconds));
      this.track.path.push({ t: t + s, at: offsetBy(at, yaw, 0, metres), yaw });
    }
  }

  /** Turns on the spot, in the time the steps take unless there is less. Returns when it ends. */
  face(t: number, toward: GroundPoint | number, seconds = Infinity): number {
    const here = this.cut(t);
    const yaw = typeof toward === "number" ? toward : yawToward(here.at, toward);
    const needed = turnSeconds(turnBy(0, yaw - here.yaw, 1));
    const end = t + Math.min(seconds, needed);
    this.track.path.push({ t: end, at: here.at, yaw });
    return end;
  }

  /** Travels a route and arrives at `t1`. */
  go({
    t0,
    t1,
    via,
    yaw,
    then = "stand",
    from,
    carry,
    behind,
    onward,
    gait,
    turnIn,
    square,
    watch,
    tags,
  }: Move): void {
    const here = this.cut(t0);
    const moved = travel([here.at, ...via], { t0, t1, from, carry, behind, onward });
    if (!moved) {
      if (yaw !== undefined) this.face(t0, yaw);
      this.loop(then, t0);
      return;
    }
    const { keys, topSpeed } = moved;
    const heading = moved.keys[0].yaw ?? here.yaw;
    const round = Math.abs(turnBy(0, heading - here.yaw, 1));
    const left = t1 - t0 - turnSeconds(round);
    const unhurried = left > LEISURE && (topSpeed * (t1 - t0)) / left < HURRY;
    if (round > TURN_FIRST && topSpeed > WALKING && unhurried && !from) {
      const set = this.face(t0, heading);
      this.loop("stand", t0);
      this.go({ t0: set, t1, via, yaw, then, carry, behind, onward, gait });
      return;
    }
    // Turn into the run over the first steps instead of snapping.
    const turning = turnIn ?? 0.45 + 0.3 * Math.max(0, round / (Math.PI / 2) - 1);
    // Followed all the way round: past half a circle the shortest way would change sides.
    let toward = here.yaw;
    const turned = keys.map((k) => {
      toward = turnBy(toward, k.yaw ?? toward, 1);
      const share = Math.min(1, (k.t - t0) / turning);
      return { ...k, yaw: here.yaw + (toward - here.yaw) * share };
    });
    this.track.path.push(...turned);
    this.push(gait ?? gaitFor(topSpeed), t0, t1, 0);
    if (watch) this.track.segments[this.track.segments.length - 1].watch = watch;
    if (tags) this.track.segments[this.track.segments.length - 1].tags = tags;
    this.loop(then, t1);
    if (yaw !== undefined) {
      const last = turned[turned.length - 1];
      const seconds = square ? 0 : turnSeconds(turnBy(0, yaw - (last.yaw ?? yaw), 1));
      this.track.path.push({ t: t1 + seconds, at: last.at, yaw });
    }
  }

  /** Low side steps to a spot, facing `yaw` there, ending in the ready stance. */
  shuffle({ t0, t1, to, yaw }: { t0: number; t1: number; to: GroundPoint; yaw: number }): void {
    const here = this.cut(t0);
    const [dx, dz] = [to[0] - here.at[0], to[1] - here.at[1]];
    const [c, s] = [Math.cos(here.yaw), Math.sin(here.yaw)];
    const slide = {
      x: (dx * c - dz * s) / this.scale,
      z: (dx * s + dz * c) / this.scale,
      yaw: turnBy(0, yaw - here.yaw, 1),
      seconds: t1 - t0,
    };
    const params = { ...this.params("field_shuffle"), slide };
    const end = t0 + getMotionInfo("field_shuffle", params).duration;
    this.push("field_shuffle", t0, end, 0);
    this.adjust({ slide });
    const exit = getMotionExit("field_shuffle", params);
    this.cut(end);
    this.track.path.push({
      t: end,
      at: offsetBy(here.at, here.yaw, exit.x * this.scale, exit.z * this.scale),
      yaw: here.yaw + exit.yaw,
    });
    this.carrying = { t0, end, turns: exit.yaw, until: end };
    this.loop("field_ready", end);
  }

  /** Blends the last strides of a run into the facing wanted on arrival. */
  settleFacing(t: number, yaw: number, seconds = 0.45): void {
    // What is left at the end is spread over the strides before, so that a bend never turns it round.
    const left = turnBy(0, yaw - this.where(t).yaw, 1);
    this.track.path = this.track.path.map((k) =>
      k.t > t - seconds && k.t <= t && k.yaw !== undefined
        ? { ...k, yaw: k.yaw + left * (1 - (t - k.t) / seconds) }
        : k,
    );
  }

  reach(
    hand: HandKind,
    t: number,
    target: Vec3 | null,
    ease = 0.3,
    like?: ReachConstraint["like"],
  ): void {
    this.track.reaches.push({ t, hand, target, ease, ...(like && { like }) });
  }

  hand(hand: HandKind, t: number): Vec3 {
    return handPoint(this.fresh(), t, hand);
  }

  /** When between two times the glove and the throwing hand are last together. */
  handsMeet(from: number, until: number): number {
    const track = this.fresh();
    let [closest, nearest] = [Infinity, from];
    // Backward, because the hands part only just before the end.
    for (let t = until; t >= from; ) {
      const { pose } = sampleActor(track, t);
      const [a, b] = (["glove", "throwing"] as const).map((hand) =>
        ballPoint(pose, hand, track.throws),
      );
      const metres = Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
      if (metres < TOGETHER) return t;
      if (metres < closest) [closest, nearest] = [metres, t];
      // Hands far apart are not together a sixtieth of a second later either.
      t -= metres > 0.6 ? 1 / 30 : 1 / 60;
    }
    return nearest;
  }

  hide(t: number): void {
    this.track.visible = [this.track.visible[0], t];
  }
}
