import type { GroundPoint, Vec3 } from "../field/geometry";
import type { Physique } from "../motion/physique";
import type { MotionName, MotionParams } from "../motion/types";

/**
 * A play script is the single timeline that every presentation system reads: actors, ball,
 * cameras, sound, booth and scorebug. It is built once, purely, from a typed play event, and
 * only ever sampled afterwards — so pause, seek, skip and replay cannot desynchronize it.
 */

/** Fielding role, umpire, batter, or a runner keyed by the base they started from. */
export type ActorRole =
  | "P"
  | "C"
  | "1B"
  | "2B"
  | "3B"
  | "SS"
  | "LF"
  | "CF"
  | "RF"
  | "batter"
  | "on_deck"
  | "runner_1"
  | "runner_2"
  | "runner_3"
  | "relief"
  /** Players leaving the field: batters and runners put out, runners who scored, a side retired. */
  | `exit_${number}`
  /** Teammates in the dugout, present only while a camera is on them. */
  | `bench_${number}`
  /** Relievers and catchers in the bullpens, present while somebody may see them. */
  | `pen_${number}`
  /** Teammates who come out of the dugout to celebrate. */
  | `mate_${number}`
  /** Base coaches of the side at bat. */
  | "coach_first"
  | "coach_third"
  | "ump_plate"
  | "ump_first"
  | "ump_second"
  | "ump_third";

export interface PathKey {
  t: number;
  at: GroundPoint;
  /** Facing; defaults to the direction of travel. */
  yaw?: number;
}

export interface ActorSegment {
  t0: number;
  t1: number;
  motion: MotionName;
  /** Motion-local time at `t0`. */
  offset: number;
  params: MotionParams;
  /** Where the eyes stay, for someone running after a ball or waiting for its catch. */
  watch?: readonly [x: number, z: number];
}

/** Pulls a hand to a world-space point around `t`, so catches and tags truly touch. */
export interface ReachConstraint {
  t: number;
  hand: "glove" | "throwing";
  /** Null for a gesture that touches nothing. */
  target: Vec3 | null;
  /** Seconds of ease on either side. */
  ease: number;
  /** A greeting whose arm movement goes with it, for somebody who is walking meanwhile. */
  like?: "high_five" | "handshake";
}

export interface ActorTrack {
  role: ActorRole;
  team: 0 | 1 | null;
  playerId: string | null;
  /** Size and build, the same for a player all game. */
  physique: Physique;
  throws: "L" | "R";
  path: PathKey[];
  segments: ActorSegment[];
  reaches: ReachConstraint[];
  /** When a ball is in the throwing hand, whose fingers close on it. */
  ballInHand?: readonly (readonly [from: number, to: number])[];
  equipment: {
    glove: "none" | "field" | "mitt";
    head: "cap" | "helmet" | "mask";
    /** Which ear a batting helmet covers: the one toward the pitcher. */
    earFlap?: "l" | "r";
    /** Bat is in hand until this time; undefined = never holds one. */
    batUntil?: number;
  };
  /** Actor is on camera only within this window. */
  visible: readonly [from: number, to: number];
}

export type BallSegment =
  | { t0: number; t1: number; kind: "held"; by: ActorRole; hand: "glove" | "throwing" }
  /** Constant-acceleration flight; `accel` includes gravity plus pitch break. */
  | { t0: number; t1: number; kind: "flight"; from: Vec3; to: Vec3; accel: Vec3 }
  | { t0: number; t1: number; kind: "roll"; from: Vec3; to: Vec3 }
  | { t0: number; t1: number; kind: "dead"; at: Vec3 };

export type SoundId =
  | "bat_solid"
  | "bat_weak"
  | "bat_foul"
  | "bat_bunt"
  | "glove_pop"
  | "glove_catch"
  | "backstop"
  | "wall"
  | "slide"
  | "run_steps"
  | "bat_drop";

export type UmpireCall = "ball" | "strike" | "strikeout" | "foul" | "out" | "safe" | "play_ball";

/** What fielders shout to each other: claiming a ball, leaving it, a base to throw to, a steal. */
export type PlayerCall = "mine" | "yours" | "one" | "going";

export type CrowdReaction =
  | "murmur"
  | "anticipate"
  | "cheer"
  | "roar"
  | "applause"
  | "groan"
  | "gasp"
  | "boo"
  | "stretch";

export type OrganPiece =
  | "at_bat"
  | "charge"
  | "clap"
  | "tension"
  | "strikeout"
  | "run"
  | "homerun"
  | "half_inning"
  | "pregame"
  | "stretch"
  | "victory"
  | "postgame"
  | "pitching_change";

/** What the booth is being invited to talk about; the booth decides whether to. */
export type BoothBeat =
  | "welcome"
  /** The introductions before the first pitch. */
  | "starters"
  | "lineup_away"
  | "lineup_home"
  | "matchup"
  | "between_pitches"
  | "windup"
  | "contact"
  /** The ball is caught, and a runner is still on his way. */
  | "caught"
  /** A runner is out on a ball on the ground, and the play goes on. */
  | "first_out"
  /** The second out of a double play is made. */
  | "second_out"
  | "result"
  | "aftermath"
  /** A close pitch is about to be shown again: what did it look like? */
  | "breakdown"
  /** The replay has stopped with the ball at the zone: what was it? */
  | "verdict"
  | "substitution"
  | "decision"
  | "half_break"
  | "stretch"
  | "final";

/** What the home bench shouts: "Good eye!", "Let's go, right here!", "Two hands!" and so on. */
export type BenchLine = "eye" | "go" | "battle" | "runner" | "stay" | "hands";

export type Cue = { t: number } & (
  | { kind: "sound"; sound: SoundId; at: Vec3; gain: number }
  | { kind: "umpire"; call: UmpireCall }
  | { kind: "player"; call: PlayerCall; by: ActorRole; at: Vec3 }
  | { kind: "bench"; line: BenchLine }
  | { kind: "crowd"; reaction: CrowdReaction; intensity: number; favors: 0 | 1 | null }
  | { kind: "organ"; piece: OrganPiece; maxDuration: number }
  | { kind: "booth"; beat: BoothBeat }
  /** The outcome is now public: scorebug, log and stats may show `event.after`. */
  | { kind: "reveal" }
);

export type ShotKind =
  | "center_field"
  /** Close on the plate from the outfield, for a pitch and the strike zone. */
  | "plate_zone"
  | "behind_plate"
  | "behind_pitcher"
  | "batter_close"
  | "pitcher_close"
  | "infield_action"
  | "outfield_track"
  | "runner"
  | "wide"
  | "dugout"
  | "crowd"
  | "overview"
  | "outfield_high"
  | "infield_high"
  | "first_base_side"
  | "third_base_side"
  | "pitcher_profile"
  | "player_close"
  /** Head and shoulders, for how someone feels about what just happened. */
  | "face_close"
  | "scoreboard"
  | "skyline"
  | "mound_visit"
  /** From the back wall of the bullpen near `focus`: the mounds, the gate and the field behind. */
  | "bullpen"
  /** Low, from the infield side of `focus`: people celebrating, or `subject` among them. */
  | "gathering"
  | "greeting"
  /** Pitcher and the runner on first in one picture. */
  | "holding_runner"
  /** Pairs playing catch around `focus`, along their throws from beside the dugout near them. */
  | "throwing_line";

/** How much of a person fills the picture: head to toe, from the waist up, or the face. */
export type FigureSize = "full" | "waist" | "face";

export interface Shot {
  t: number;
  kind: ShotKind;
  /** Role the camera follows, or the ball. */
  subject: ActorRole | "ball" | null;
  /** Spot the shot is framed around when nothing is followed, or there is no room for more. */
  focus?: GroundPoint;
  /** For pictures of one person; each kind has its usual size. `infield_action` has `full` only. */
  size?: FigureSize;
  /** Starts wider than `size` and closes in gently. On the pitching shot, starts on the infield. */
  opens?: boolean;
  /** Metres from the middle of the plate that a replayed pitch crosses it, toward first base. */
  pitchX?: number;
}

/**
 * Glove work beyond the routine: a dive, a leap, a long run, a long throw from the backhand side,
 * a double play, a liner snagged in the infield.
 */
export type GreatPlay = "dive" | "stop" | "leap" | "run" | "hole" | "turn" | "snag";

export interface BattedDirection {
  toward: "left" | "left_center" | "center" | "right_center" | "right";
  fielder: ActorRole | null;
  /** An outfielder has a long way to go for it, whether it is caught or not. */
  chased?: boolean;
  /** How the out was made, if it took something special. Known only once the play is over. */
  great?: GreatPlay | null;
}

/** What drawing a play has to know about it. The game's own events say more. */
export type PlayFacts = { seq: number; battingTeam: 0 | 1 } & (
  | { kind: "pitch" | "steal" | "defensive_shift" | "session" }
  | { kind: "pitching_change" | "pinch_hitter" | "pinch_runner"; outId: string }
);

export interface PlayScript<Event extends PlayFacts = PlayFacts> {
  event: Event;
  /** Seconds at natural speed. */
  duration: number;
  /** First moment the outcome may be known. */
  revealAt: number;
  /** When the pitch gets to the plate, or would have on an intentional walk. Missing without one. */
  thrownAt?: number;
  /** 0 routine … 1 unforgettable. Drives replay, cinematics and booth energy. */
  significance: number;
  /** Portion worth replaying. */
  highlight: readonly [from: number, to: number];
  actors: ActorTrack[];
  ball: BallSegment[];
  /** Balls people warm up with, on the field and in the bullpens. Each is in the picture only while it has a segment. */
  spareBalls: BallSegment[][];
  cues: Cue[];
  shots: Shot[];
  /** Where a batted ball goes; null when nothing was put in play. */
  hit: BattedDirection | null;
  /** Only before the first pitch: what is up on the screen from when on. */
  boards?: readonly PregameMoment[];
  /**
   * Only before the first pitch: scripts shown one after another, each from `from` seconds into
   * this one and on a clock of its own. Cues, shots and boards of the whole are in this script;
   * its people and balls are those of the last act.
   */
  acts?: readonly { from: number; script: PlayScript<Event> }[];
}

/** The matchup with its starting pitchers, or a batting order. `page` is the three hitters whose turn it is. */
export type PregameBoard = { kind: "title" } | { kind: "lineup"; team: 0 | 1; page: number };

export interface PregameMoment {
  t: number;
  board: PregameBoard | null;
}

/** How much of the ceremony between and around plays is kept. */
export type Pacing = "realistic" | "brisk" | "fast" | "instant";
