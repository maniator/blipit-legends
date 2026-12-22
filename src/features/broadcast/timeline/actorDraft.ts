import type { GroundPoint, Vec3 } from "@feat/broadcast/field/geometry";
import { distance, yawToward } from "@feat/broadcast/field/geometry";
import { groundHeight } from "@feat/broadcast/field/ground";
import type { IdleKind } from "@feat/broadcast/motion";
import {
  getMotionExit,
  getMotionInfo,
  getMotionPoint,
  planIdle,
  turnSeconds,
} from "@feat/broadcast/motion";
import type { MotionMarker, MotionName, MotionParams } from "@feat/broadcast/motion/types";

import { heightScaleOf, personOf, styleOf } from "./cosmetic";
import { offsetBy, travel } from "./route";
import type { ActorFrame, HandKind } from "./sampling";
import { handPoint, isLocomotion, sampleActor, sampleRoot, turnBy } from "./sampling";
import type { ActorRole, ActorTrack, ReachConstraint } from "./types";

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
  /** Force a gait instead of choosing one from the speed. */
  gait?: MotionName;
}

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
  /** The displacement-carrying motion most recently planned. */
  private carrying: { t0: number; end: number; turns: number } | null = null;

  constructor(options: ActorOptions) {
    this.side = options.side;
    this.track = {
      role: options.role,
      team: options.team,
      playerId: options.playerId,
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
    return heightScaleOf(this.track.playerId);
  }

  /** Travel tables are cached per track object, so sampling mid-build needs a new one. */
  private fresh(): ActorTrack {
    return { ...this.track };
  }

  where(t: number): Placement {
    const { at, yaw } = sampleRoot(this.fresh(), t);
    return { at, yaw };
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
    let here = this.where(t);
    if (this.carrying && t > this.carrying.t0 && t < this.carrying.end) {
      const { pelvis } = sampleActor(this.fresh(), t).pose;
      const { t0, end, turns } = this.carrying;
      const at = offsetBy(here.at, here.yaw, pelvis[0] * this.scale, pelvis[2] * this.scale);
      here = { at, yaw: here.yaw + (turns * (t - t0)) / (end - t0) };
      this.track.path = this.track.path.filter((k) => k.t < end);
      this.carrying = null;
      // Two keys at one instant: the path jumps, the body does not.
      this.track.path = [
        ...this.track.path.filter((k) => k.t < t),
        { t, ...this.where(t) },
        { t, ...here },
      ];
      this.loop("stand", t);
      return here;
    }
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

  loop(motion: MotionName, t: number): void {
    this.push(motion, t, FOREVER, styleOf(personOf(this.track)) * 2);
  }

  /** A motion with its own displacement hands the path over to where the body ended up. */
  private finish(
    motion: MotionName,
    { t0, end }: { t0: number; end: number },
    then: MotionName,
    target?: Vec3,
  ): void {
    if (!isLocomotion(motion)) {
      const here = this.cut(end);
      const exit = getMotionExit(motion, this.params(motion, target));
      this.track.path.push({
        t: end,
        at: offsetBy(here.at, here.yaw, exit.x * this.scale, exit.z * this.scale),
        yaw: here.yaw + exit.yaw,
      });
      const travels = Math.hypot(exit.x, exit.z) > 0.25 || Math.abs(exit.yaw) > 0.2;
      this.carrying = travels ? { t0, end, turns: exit.yaw } : null;
    }
    this.loop(then, end);
  }

  private interrupt(t: number): void {
    if (this.carrying && t > this.carrying.t0 && t < this.carrying.end) this.cut(t);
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
  sync({ motion, marker, at, then = "stand", target }: MarkedMotion): number {
    const info = getMotionInfo(motion, this.params(motion));
    const lead = info.markers[marker] ?? info.duration / 2;
    const t0 = Math.max(0, at - lead);
    const end = at - lead + info.duration;
    this.interrupt(t0);
    this.push(motion, t0, end, t0 - (at - lead), target);
    this.finish(motion, { t0, end }, then, target);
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
      const { segments } = this.track;
      const last = segments[segments.length - 1];
      last.params = { ...last.params, style };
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

  /** Where to stand, facing `yaw`, so that this motion's marker lands on a world point. */
  spotFor(motion: MotionName, marker: MotionMarker, point: Vec3, yaw: number): GroundPoint {
    const p = getMotionPoint(motion, marker, this.params(motion)) ?? ORIGIN;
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
  go({ t0, t1, via, yaw, then = "stand", from, carry, behind, onward, gait }: Move): void {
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
    const turning = 0.45 + 0.3 * Math.max(0, round / (Math.PI / 2) - 1);
    // Followed all the way round: past half a circle the shortest way would change sides.
    let toward = here.yaw;
    const turned = keys.map((k) => {
      toward = turnBy(toward, k.yaw ?? toward, 1);
      const share = Math.min(1, (k.t - t0) / turning);
      return { ...k, yaw: here.yaw + (toward - here.yaw) * share };
    });
    this.track.path.push(...turned);
    this.push(gait ?? gaitFor(topSpeed), t0, t1, 0);
    this.loop(then, t1);
    if (yaw !== undefined) {
      const last = turned[turned.length - 1];
      const seconds = turnSeconds(turnBy(0, yaw - (last.yaw ?? yaw), 1));
      this.track.path.push({ t: t1 + seconds, at: last.at, yaw });
    }
  }

  /** Blends the last strides of a run into the facing wanted on arrival. */
  settleFacing(t: number, yaw: number, seconds = 0.45): void {
    this.track.path = this.track.path.map((k) =>
      k.t > t - seconds && k.t <= t
        ? { ...k, yaw: turnBy(k.yaw ?? yaw, yaw, 1 - (t - k.t) / seconds) }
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

  hide(t: number): void {
    this.track.visible = [this.track.visible[0], t];
  }
}
