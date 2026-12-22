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
  /**
   * The pitches this batter has seen from this pitcher, first one first. A new batter or a new
   * pitcher in the middle of a count starts over, so it can be shorter than the count.
   */
  thrown: SeenPitch[];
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
  /** A foul fly by the batter who is up was dropped for an error, so he should be out already. */
  spared: boolean;
}

export interface SeenPitch {
  kind: PitchKind;
  /** Where it truly crossed. */
  spot: PlateSpot;
  call: Call;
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
  /** Where the batter thinks it will cross. */
  seen: PlateSpot;
}

export interface Launch {
  /** Metres a second off the bat. */
  speed: number;
  /** Degrees above the ground; negative is into it. */
  angle: number;
  /**
   * Degrees from center field; 45 is the first-base line, -45 the third-base line. Beyond 90 a
   * ball goes backwards, and 180 is straight back to the screen.
   */
  spray: number;
}

export interface FielderNow {
  id: PlayerId;
  spot: FieldSpot;
  x: number;
  z: number;
  /** How fast they are moving now, in metres a second. */
  vx: number;
  vz: number;
  /** Metres a second at full speed. */
  speed: number;
  /** Metres a second on a throw. */
  arm: number;
  /** Tick until which this fielder can't move or play the ball. */
  busyUntil: number;
  /** Metres run in this play. */
  ran: number;
  /** In the middle of a dive or a leap, until that tick. */
  lunge: { how: "dive" | "leap"; until: number } | null;
}

export interface RunnerNow {
  id: PlayerId;
  /** 0 is the batter's box. */
  from: 0 | 1 | 2 | 3;
  /** Last bag touched. */
  touched: 0 | Bag;
  /** Metres run from home along the bases. */
  along: number;
  /** Metres a second along the bases now; below zero is going back. */
  pace: number;
  /** Metres a second at full speed. */
  speed: number;
  /** Tick from which this runner may move. */
  starts: number;
  /** Has to go back and touch `from` after a catch. */
  mustReturn: boolean;
  done: "out" | "scored" | null;
}

/** Where a ball is at one moment, in metres. `tick` counts from the ball's release. */
export type BallPoint = readonly [tick: number, x: number, height: number, z: number];

/**
 * A ball's whole path from one release, so any tick can be read without stepping there. It is a
 * list of points with straight lines between them, so it can bend, bounce and come off a wall.
 */
export interface BallPath {
  startTick: number;
  /** In order of time. The ball stays at the last one. */
  points: readonly BallPoint[];
  /** Ticks from the release until it touches the ground or a wall: no catch is an out after that. */
  lands: number;
  /** Leaves play, and when: over the fence, over it on a bounce, or down in foul ground. */
  leaves: { tick: number; how: "fence" | "bounce" | "foul" } | null;
}

export type BallNow =
  | { mode: "batted" | "loose"; path: BallPath }
  | { mode: "thrown"; path: BallPath; to: ThrowTo; wild: boolean }
  | { mode: "held"; by: PlayerId; since: number };

/**
 * How hard a chance was. A mistake on anything but a routine one is no error: the rules ask for
 * ordinary effort only.
 */
export type Effort = "routine" | "running" | "dive" | "leap";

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
  /** Where the batted ball comes down, or would have had nobody caught it. */
  landing: GroundSpot | null;
  /** Hit into foul ground: an out if it is caught, a foul once it isn't. */
  foul: boolean;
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
  errors: { id: PlayerId; tick: number; how: "drop" | "throw"; inAir: boolean; effort: Effort }[];
  caught: boolean;
  infieldFly: boolean;
  over: "fence" | "bounce" | "foul" | null;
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

export type Call =
  | "ball"
  | "calledStrike"
  | "swingingStrike"
  | "foul"
  /** Off the bat straight into the catcher's glove, and held: a strike like any miss, and live. */
  | "foulTip"
  | "inPlay"
  | "hitBatter";

/** A swing the batter tried to hold up, and what the umpires made of it. */
export interface CheckedSwing {
  /** How far the bat came, from 0 to 1. Past a half it is a swing. */
  reach: number;
  /** Seconds after the release at which the bat stopped. */
  stops: number;
  /** What was ruled. */
  went: boolean;
  /** Who ruled it. The plate umpire asks down the line when it is close. */
  by: "plate" | "first" | "third";
}

export interface Foul {
  /**
   * `tip` into the glove, `back` to the screen, `line` low up the first- or third-base side,
   * `stands` in the air to that side, `pop` high up, `foot` straight down at the plate.
   */
  kind: "tip" | "back" | "line" | "stands" | "pop" | "foot";
  launch: Launch;
}

/** What is worth keeping of a live play once it is over. */
export interface PlaySummary {
  away: LivePlay["away"];
  steal: { runner: PlayerId; to: Bag; safe: boolean } | null;
  errors: PlayerId[];
  fieldedBy: FieldSpot | null;
  launch: Launch | null;
  /** Where the batted ball came down, or would have had nobody caught it. */
  landing: GroundSpot | null;
  track: Track | null;
}

/**
 * The pitch behind a ruling, with all that a review of the call needs. While a ball hit into foul
 * ground is in the air `call` says "inPlay"; it is settled, and announced, when the play is dead.
 */
export interface CalledPitch {
  flight: PitchFlight;
  call: Call;
  correct: boolean;
  check: CheckedSwing | null;
  /** Set for a foul, a foul tip, and an out on a ball caught in foul ground. */
  foul: Foul | null;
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
  /** What a person at bat or on the mound answered, until the next step uses it. */
  chosen: PitchPlan | SwingAnswer | null;
  /** Orders waiting for a legal moment. */
  waiting: Order[];
  /** Number of the next event. */
  nextEvent: number;
}

/**
 * How far to move a game. `now` takes the answer and the orders and doesn't move it at all, so
 * several changes can be made between two pitches.
 */
export type StopAt = "now" | "tick" | "phase" | "pitch" | "half" | "final";
