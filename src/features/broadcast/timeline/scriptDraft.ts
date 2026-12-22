import type { Vec3 } from "@feat/broadcast/field/geometry";
import { yawToward } from "@feat/broadcast/field/geometry";
import type { MotionName } from "@feat/broadcast/motion/types";
import type { State } from "@feat/gameplay/context/index";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";

import type { ActorOptions } from "./actorDraft";
import { ActorDraft } from "./actorDraft";
import { BallDraft } from "./ballDraft";
import { flight } from "./ballistics";
import { physiqueOf } from "./physique";
import type { HandKind } from "./sampling";
import type {
  ActorRole,
  BallSegment,
  BattedDirection,
  Cue,
  PlayScript,
  Shot,
  SoundId,
} from "./types";
import type { Span } from "./waiting";
import { fillWaits } from "./waiting";
import { weariness } from "./weariness";

interface Throw {
  from: ActorRole;
  to: ActorRole;
  release: number;
  arrive: number;
  /** Null when the thrower is already in a motion that releases it then, as on a pivot. */
  throwMotion?: MotionName | null;
  /** Null when the receiver is already playing the motion that catches it. */
  catchMotion?: MotionName | null;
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
const TRANSFER = 0.4;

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
  significance = 0;
  /** When a home run hitter touches the plate; the greeting starts here. Zero otherwise. */
  plateAt = 0;
  highlight: readonly [number, number] = [0, 0];
  hit: BattedDirection | null = null;
  /** The umpire's call that the picture stays for and until when; `beaten` is the runner's arrival. */
  call: { by: ActorRole; bag: 0 | 1 | 2 | 3; beaten: number; t: number; until: number } | null =
    null;
  /** When nothing is at stake and people may fidget. */
  readonly quiet: Span[] = [];

  constructor(private readonly state: State) {}

  add(options: ActorOptions): ActorDraft {
    const actor = new ActorDraft(options, physiqueOf(this.state, options));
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
    then = "stand",
    ball = this.gameBall,
    path = (hand, glove) => [flight(release, arrive, hand, glove)],
    gain = 0.7,
  }: Throw): Vec3 {
    const thrower = this.get(from);
    const catcher = this.get(to);
    const target = this.receive({ to, from, arrive, catchMotion, then });
    if (throwMotion) {
      const start = Math.max(0, release - 0.6);
      thrower.face(start, yawToward(thrower.where(start).at, catcher.where(arrive).at), 0.3);
      thrower.sync({ motion: throwMotion, marker: "release", at: release, then });
    }
    ball.hold(Math.max(0, release - TRANSFER), from, "throwing");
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
    then,
  }: Required<Pick<Throw, "to" | "from" | "arrive" | "catchMotion" | "then">>): Vec3 {
    const catcher = this.get(to);
    const source = this.get(from).where(arrive).at;
    if (!catchMotion) {
      const point = catcher.hand("glove", arrive);
      return point;
    }
    const here = catcher.where(arrive);
    const yaw = yawToward(here.at, source);
    catcher.face(Math.max(0, arrive - 0.75), yaw, 0.25);
    catcher.sync({ motion: catchMotion, marker: "catch", at: arrive, then });
    const point = catcher.markerPoint(catchMotion, "catch", { at: here.at, yaw });
    catcher.reach("glove", arrive, point);
    return point;
  }

  finish(event: PlayEvent, duration: number): PlayScript {
    return {
      event,
      duration,
      revealAt: this.revealAt,
      significance: this.significance,
      highlight: this.highlight,
      actors: [...this.actors.values()].map(({ track }) =>
        fillWaits(track, {
          quiet: this.quiet,
          seed: `${event.seq}`,
          duration,
          shots: this.shots,
          worn: weariness(event.before),
        }),
      ),
      ball: this.ball,
      spareBalls: this.spares.map(({ segments }) => segments),
      cues: [...this.cues].sort((a, b) => a.t - b.t),
      shots: [...this.shots].sort((a, b) => a.t - b.t),
      hit: this.hit,
    };
  }
}
