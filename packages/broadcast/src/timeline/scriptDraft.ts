import type { GroundPoint, Vec3 } from "@blipit/scene3d/field/geometry";
import { yawToward } from "@blipit/scene3d/field/geometry";
import type { MotionName } from "@blipit/scene3d/motion/types";
import { flight } from "@blipit/scene3d/timeline/ballistics";
import type { HandKind } from "@blipit/scene3d/timeline/sampling";
import { turnBy } from "@blipit/scene3d/timeline/sampling";
import type {
  ActorRole,
  BallSegment,
  BattedDirection,
  Cue,
  Shot,
  SoundId,
} from "@blipit/scene3d/timeline/types";
import type { State } from "@feat/gameplay/context/index";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";

import type { ActorOptions } from "./actorDraft";
import { ActorDraft } from "./actorDraft";
import { BallDraft } from "./ballDraft";
import { handleBall } from "./ballInHand";
import { physiqueOf, type SavedPlayerLooks } from "./physique";
import type { PlayScript } from "./playScript";
import type { Span } from "./waiting";
import { fillWaits } from "./waiting";
import { weariness } from "./weariness";

/** Seconds before a throw comes in between which whoever it is for turns to it. */
const SQUARES = { first: 0.75, latest: 0.3 };
/** Radians: how far round to the next base someone already stands as the ball comes. */
const HALF_OPEN = 0.7;
/** A throw on from a base turns by whole steps, so that a few versions of it serve every game. */
const TURN_STEP = Math.PI / 12;
export const squaredBetween = (source: number, onward: number): { yaw: number; turn: number } => {
  const between = turnBy(0, onward - source, 1);
  const open = Math.sign(between) * Math.min(HALF_OPEN, Math.abs(between));
  const turn = Math.round((between - open) / TURN_STEP) * TURN_STEP;
  return { yaw: source + between - turn, turn };
};

interface Throw {
  from: ActorRole;
  to: ActorRole;
  release: number;
  arrive: number;
  /** Null when the thrower is already in a motion that releases it then, as on a pivot. */
  throwMotion?: MotionName | null;
  /** Null when the receiver is already playing the motion that catches it. */
  catchMotion?: MotionName | null;
  /** The thrower steps clear of somebody standing on the throwing side. */
  clear?: boolean;
  /** There is time to stop and turn before the throw begins. */
  unhurried?: boolean;
  /** Whoever it is for may still be on the way: the turn to the ball waits until they are there. */
  stillComing?: boolean;
  /** Where the receiver throws it next, in the same motion. */
  onward?: GroundPoint;
  /** What each of them does afterwards. */
  then?: MotionName;
  /** Another ball than the one the game is played with. */
  ball?: BallDraft;
  /** The way from hand to glove, when it isn't straight through the air. */
  path?: (from: Vec3, to: Vec3) => BallSegment[];
  /** How loud the catch is. */
  gain?: number;
}

/** Seconds before release that the ball leaves the glove. */
const TRANSFER = 0.8;
/** By this long before the release the hands have long parted. */
const LET_GO = 0.2;

/** Everything one script needs while it is being written. */
export class ScriptDraft {
  readonly actors = new Map<ActorRole, ActorDraft>();
  private readonly gameBall = new BallDraft();
  private readonly spares: BallDraft[] = [];
  /** Who scored the run that won the game on a hit. */
  wonBy: ActorRole | null = null;
  readonly cues: Cue[] = [];
  readonly shots: Shot[] = [];
  revealAt = 0;
  thrownAt: number | undefined;
  significance = 0;
  /** Somebody watches from the stands, and can see any part of the ballpark at any time. */
  fromStands = false;
  /** When a home run hitter touches the plate; the greeting starts here. Zero otherwise. */
  plateAt = 0;
  highlight: readonly [number, number] = [0, 0];
  hit: BattedDirection | null = null;
  /** The umpire's call that the picture stays for and until when; `beaten` is the runner's arrival. */
  call: { by: ActorRole; bag: 0 | 1 | 2 | 3; beaten: number; t: number; until: number } | null =
    null;
  /** When nothing is at stake and people may fidget. */
  readonly quiet: Span[] = [];

  constructor(
    private readonly state: State,
    private readonly saved?: SavedPlayerLooks,
  ) {}

  add(options: ActorOptions): ActorDraft {
    const actor = new ActorDraft(options, physiqueOf(this.state, options, this.saved));
    this.actors.set(options.role, actor);
    return actor;
  }

  get(role: ActorRole): ActorDraft {
    const actor = this.actors.get(role);
    if (!actor) throw new Error(`No ${role} on the field`);
    return actor;
  }

  cue(cue: Cue): void {
    this.cues.push(cue);
  }

  sound(t: number, sound: SoundId, at: Vec3, gain = 0.8): void {
    this.cue({ t, kind: "sound", sound, at, gain });
  }

  shot(shot: Shot): void {
    this.shots.push(shot);
  }

  /** The ball the game is played with. */
  get ball(): BallSegment[] {
    return this.gameBall.segments;
  }

  /** One more ball, for people warming up. It is gone once its last segment is over. */
  spareBall(): BallDraft {
    const ball = new BallDraft();
    this.spares.push(ball);
    return ball;
  }

  hold(t0: number, by: ActorRole, hand: HandKind): void {
    this.gameBall.hold(t0, by, hand);
  }

  /** The ball goes from the glove to the throwing hand while the two are together. */
  passToHand(
    by: ActorRole,
    release: number,
    { earliest = release - TRANSFER, ball = this.gameBall } = {},
  ): void {
    const last = ball.segments[ball.segments.length - 1];
    const has = last?.kind === "held" && last.by === by;
    const from = Math.max(0, earliest, has ? last.t0 : 0);
    if (has && last.hand === "throwing") return ball.hold(from, by, "throwing");
    const until = Math.max(from, release - LET_GO);
    ball.hold(this.get(by).handsMeet(from, until), by, "throwing");
  }

  fly(...segments: BallSegment[]): void {
    this.gameBall.fly(...segments);
  }

  dead(t0: number, at: Vec3): void {
    this.gameBall.dead(t0, at);
  }

  /** One player throws and another catches: motions, ball, glove and sound all meet. */
  throwTo({
    from,
    to,
    release,
    arrive,
    throwMotion = "field_throw",
    catchMotion = "field_catch_high",
    clear,
    onward,
    unhurried,
    stillComing = false,
    then = "stand",
    ball = this.gameBall,
    path = (hand, glove) => [flight(release, arrive, hand, glove)],
    gain = 0.7,
  }: Throw): Vec3 {
    const thrower = this.get(from);
    const catcher = this.get(to);
    const target = this.receive({ to, from, arrive, catchMotion, onward, then, stillComing });
    if (throwMotion) {
      const start = Math.max(0, release - (unhurried ? 1.3 : 0.6));
      thrower.halt(start);
      thrower.face(
        start,
        yawToward(thrower.where(start).at, catcher.where(arrive).at),
        unhurried ? 0.7 : 0.3,
      );
      thrower.sync({ motion: throwMotion, marker: "release", at: release, then, clear });
    }
    this.passToHand(from, release, { ball });
    ball.fly(...path(thrower.hand("throwing", release), target));
    ball.hold(arrive, to, "glove");
    this.sound(arrive, "glove_catch", target, gain);
    return target;
  }

  private receive({
    to,
    from,
    arrive,
    catchMotion,
    onward,
    then,
    stillComing,
  }: Required<Pick<Throw, "to" | "from" | "arrive" | "catchMotion" | "then" | "stillComing">> &
    Pick<Throw, "onward">): Vec3 {
    const catcher = this.get(to);
    const source = this.get(from).where(arrive).at;
    if (!catchMotion) {
      const point = catcher.hand("glove", arrive);
      return point;
    }
    const here = catcher.where(arrive);
    const { yaw, turn } = onward
      ? squaredBetween(yawToward(here.at, source), yawToward(here.at, onward))
      : { yaw: yawToward(here.at, source), turn: 0 };
    // Turning would stop someone who is still on the way to the bag.
    const there = stillComing ? Math.min(catcher.arrival, arrive - SQUARES.latest) : 0;
    catcher.face(Math.max(0, arrive - SQUARES.first, there), yaw, 0.25);
    catcher.sync({ motion: catchMotion, marker: "catch", at: arrive, then, turn });
    const point = catcher.markerPoint(catchMotion, "catch", { at: here.at, yaw });
    catcher.reach("glove", arrive, point);
    return point;
  }

  finish(event: PlayEvent, duration: number): PlayScript {
    const waited = [...this.actors.values()].map(({ track }) =>
      fillWaits(track, {
        quiet: this.quiet,
        seed: `${event.seq}`,
        duration,
        shots: this.shots,
        worn: weariness(event.before),
      }),
    );
    const { actors, ball, spareBalls } = handleBall(waited, {
      ball: this.ball,
      spareBalls: this.spares.map(({ segments }) => segments),
    });
    return {
      event,
      duration,
      revealAt: this.revealAt,
      thrownAt: this.thrownAt,
      significance: this.significance,
      highlight: this.highlight,
      actors,
      ball,
      spareBalls,
      cues: [...this.cues].sort((a, b) => a.t - b.t),
      shots: [...this.shots].sort((a, b) => a.t - b.t),
      hit: this.hit,
    };
  }
}
