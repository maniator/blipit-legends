import type { Bag, FieldSpot, PlayerId, Side, TeamSheet } from "./people";
import type {
  FieldIntent,
  GroundSpot,
  ManagerSettings,
  Order,
  PitchKind,
  PitchOrder,
  PlateSpot,
  Question,
  RunIntent,
  Strategy,
  SwingAnswer,
  ThrowTo,
} from "./seats";

export interface Rules {
  innings: number;
  /** Start extra half-innings with a runner on second. */
  extraInningRunner: boolean;
}

export interface Umpire {
  id: string;
  name: string;
  /** Wrong calls in every 1,000 pitches the batter takes. */
  missRate: number;
  /** Which way the mistakes lean. */
  zone: "tight" | "average" | "wide";
}

export interface Weather {
  /** Metres a second, blowing toward: x to the first-base side, z negative to center field. */
  wind: GroundSpot;
  celsius: number;
}

/** Fixed at the first pitch and never changed. */
export interface Setup {
  gameId: string;
  seed: number;
  teams: readonly [TeamSheet, TeamSheet];
  rules: Rules;
  /** Absent means an average umpire. */
  umpires?: { plate: Umpire; first: Umpire; second: Umpire; third: Umpire };
  /** Absent means a mild day with no wind. */
  weather?: Weather;
  /** Keep where everyone was during each play, for a picture. Off for skipped games. */
  tracks: boolean;
}

export interface OnBase {
  id: PlayerId;
  /** The pitcher charged if this runner scores. */
  pitcher: PlayerId;
  /** False for a runner who reached on an error or started the inning on second. */
  earned: boolean;
}

export interface TeamNow {
  batting: PlayerId[];
  /** Index in `batting` of the batter who is up, or up next. */
  up: number;
  fielders: Record<FieldSpot, PlayerId>;
  bench: PlayerId[];
  bullpen: PlayerId[];
  /** Out of the game for good. */
  used: PlayerId[];
  pitches: number;
  battersFaced: number;
  /** Runs charged to the pitcher who is in now. */
  allowed: number;
  /** Times each batter has come up, which is what tires a hitter during a game. */
  turns: Record<PlayerId, number>;
  strategy: Strategy;
  shift: boolean;
  settings: ManagerSettings;
}

/** Everything the next pitch depends on, and nothing else. */
export interface Situation {
  inning: number;
  batting: Side;
  outs: number;
  balls: number;
  strikes: number;
  score: [number, number];
  bases: [OnBase | null, OnBase | null, OnBase | null];
  teams: [TeamNow, TeamNow];
  /** Counts up with every pitch; part of the key for every random draw. */
  pitchNo: number;
  /** Order for the next pitch only, but a bunt stays on until two strikes. */
  order: PitchOrder;
  /** How this one batter should hit, when a pinch hitter was sent up with a style. */
  style: Strategy | null;
  /** Runner told to go on the next pitch, and again after a foul. */
  going: PlayerId | null;
  /** Manager questions already answered for this batter, by side and group. */
  asked: string[];
  /** Outs the fielders gave away this half inning; runs after a third one are not earned. */
  missedOuts: number;
}

export interface PitchPlan {
  kind: PitchKind;
  target: PlateSpot;
}

export interface PitchFlight {
  kind: PitchKind;
  /** Metres a second at release. */
  speed: number;
  /** Seconds from release to the plate. */
  arrives: number;
  /** Where it truly crosses. */
  spot: PlateSpot;
  /** How far the batter's eye is off for this pitch. */
  seen: PlateSpot;
}

export interface Launch {
  /** Metres a second off the bat. */
  speed: number;
  /** Degrees above the ground; negative is into it. */
  angle: number;
  /** Degrees from center field; 45 is the first-base line, -45 the third-base line. */
  spray: number;
}

export interface FielderNow {
  id: PlayerId;
  spot: FieldSpot;
  x: number;
  z: number;
  /** Metres a second. */
  speed: number;
  /** Metres a second on a throw. */
  arm: number;
  /** Tick until which this fielder can't move or play the ball. */
  busyUntil: number;
}

export interface RunnerNow {
  id: PlayerId;
  /** 0 is the batter's box. */
  from: 0 | 1 | 2 | 3;
  /** Last bag touched. */
  touched: 0 | Bag;
  /** Metres run from home along the bases. */
  along: number;
  speed: number;
  /** Tick from which this runner may move. */
  starts: number;
  /** Has to go back and touch `from` after a catch. */
  mustReturn: boolean;
  done: "out" | "scored" | null;
}

/** A ball's whole path from one release, so any tick can be read without stepping there. */
export interface BallPath {
  from: GroundSpot;
  /** Unit direction along the ground. */
  dir: GroundSpot;
  startTick: number;
  /** Seconds in the air, 0 for a ball on the ground from the start. */
  hang: number;
  /** Metres covered in the air. */
  carry: number;
  /** Metres above the hand or bat at the top. */
  peak: number;
  /** Metres a second when it starts to roll. */
  roll: number;
  /** Metres from the start at which a wall stops it. */
  wall: number;
  /** Leaves the field of play, and when. */
  leaves: { tick: number; how: "fence" | "bounce" } | null;
}

export type BallNow =
  | { mode: "batted" | "loose"; path: BallPath }
  | { mode: "thrown"; path: BallPath; to: ThrowTo; wild: boolean }
  | { mode: "held"; by: PlayerId; since: number };

export interface OutMade {
  id: PlayerId;
  how: "strikeout" | "caught" | "force" | "tag" | "doubledOff" | "infieldFly";
  /** Everyone who handled the ball on the way to the out, last one makes it. */
  credit: PlayerId[];
  /** The bag it was made at, or null for a catch, a tag between bags or a strikeout. */
  at: Bag | null;
  tick: number;
}

/** Where everyone was, sampled every `every` ticks. Centimetres, so it stays small. */
export interface Track {
  every: number;
  /** Tick of the first row. Above 0 when the game was reopened in the middle of the play. */
  from: number;
  who: PlayerId[];
  /** One row per sample: x and z for each of `who`, then the ball's x, height and z. */
  rows: number[][];
}

export interface LivePlay {
  tick: number;
  start: "contact" | "steal" | "loose";
  /** A pitch that got away: the pitcher's doing, or the catcher's. */
  away: "wildPitch" | "passedBall" | null;
  /** Runner who left with the pitch and keeps going until the next bag. */
  going: PlayerId | null;
  launch: Launch | null;
  bunt: boolean;
  ball: BallNow;
  fielders: FielderNow[];
  /** Lead runner first; the batter, if running, last. */
  runners: RunnerNow[];
  outsBefore: number;
  outs: OutMade[];
  scored: { id: PlayerId; tick: number }[];
  /** Every bag touched for the first time in this play. */
  reached: { id: PlayerId; bag: Bag; tick: number }[];
  /** Who got to the ball first. */
  firstUp: PlayerId | null;
  /** Players who handled the ball since the last out. */
  handled: PlayerId[];
  /** Mistakes. The scorer decides afterwards which of them were errors. */
  errors: { id: PlayerId; tick: number; how: "drop" | "throw"; inAir: boolean }[];
  caught: boolean;
  infieldFly: boolean;
  over: "fence" | "bounce" | null;
  throws: number;
  /** Ticks in a row in which nothing was left to happen. */
  quiet: number;
  /** Steady control from people, with the tick it came in. */
  control: Record<PlayerId, { tick: number; intent: FieldIntent | RunIntent }>;
  /** What each player is trying to do, renewed every few ticks. */
  intents: Record<PlayerId, FieldIntent | RunIntent>;
  track: Track | null;
}

export type BatterResult =
  | "single"
  | "double"
  | "triple"
  | "homeRun"
  | "walk"
  | "intentionalWalk"
  | "hitByPitch"
  | "strikeout"
  | "out"
  | "error"
  | "fieldersChoice"
  | "sacrificeFly"
  | "sacrificeBunt";

/** What the referee decided once the ball is dead. */
export interface Ruling {
  outs: OutMade[];
  runs: { id: PlayerId; pitcher: PlayerId; earned: boolean; battedIn: boolean }[];
  bases: Situation["bases"];
  /** Null when the batter is still up. */
  batter: BatterResult | null;
  count: { balls: number; strikes: number };
}

export type Call = "ball" | "calledStrike" | "swingingStrike" | "foul" | "inPlay" | "hitBatter";

/** What is worth keeping of a live play once it is over. */
export interface PlaySummary {
  away: LivePlay["away"];
  steal: { runner: PlayerId; to: Bag; safe: boolean } | null;
  errors: PlayerId[];
  fieldedBy: FieldSpot | null;
  track: Track | null;
}

/** The pitch behind a ruling, with all that a review of the call needs. */
export interface CalledPitch {
  flight: PitchFlight;
  call: Call;
  correct: boolean;
}

/**
 * Where the game stands within a pitch. Plain data, so a game can be saved at any of them.
 * The ball is live from `flight` until `dead`.
 */
export type Phase =
  | { at: "between" }
  | { at: "set" }
  | { at: "delivery"; plan: PitchPlan }
  | { at: "flight"; flight: PitchFlight }
  | { at: "plate"; flight: PitchFlight; swing: SwingAnswer; bunt: boolean }
  | {
      at: "live";
      play: LivePlay;
      /** The count to go on with, or null when this pitch ends the batter's turn. */
      count: { balls: number; strikes: number } | null;
      /** What the pitch itself already settled, such as a strikeout. */
      decided: BatterResult | null;
      pitch: CalledPitch;
    }
  /** Ruled, but not yet written on the scoreboard: the moment a call could be reviewed. */
  | { at: "dead"; ruling: Ruling; play: PlaySummary | null; pitch: CalledPitch | null }
  | { at: "final" };

export interface Game {
  /** Engine version that began it. */
  engine: string;
  /** Newer versions that played it on after it was reopened. */
  continuedBy: string[];
  setup: Setup;
  now: Situation;
  phase: Phase;
  /** Seats a person holds, as `seatKey` strings. Every other seat is the computer's. */
  held: string[];
  open: Question | null;
  /** Orders waiting for a legal moment. */
  waiting: Order[];
  /** Number of the next event. */
  nextEvent: number;
}

export type StopAt = "tick" | "phase" | "pitch" | "half" | "final";
