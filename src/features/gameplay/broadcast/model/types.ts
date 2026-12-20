import type { PitchType } from "@feat/gameplay/constants/pitchTypes";
import type { ContactShape, SimulationOutcome } from "@feat/gameplay/context/simulationEvents";
import type { SubstitutionRole } from "@feat/gameplay/context/substitutionRole";

export type Vec3 = [number, number, number];

export type PlayerRole =
  | "pitcher"
  | "batter"
  | "catcher"
  | "fielder"
  | "runner"
  | "umpire"
  | "coach"
  | "reserve"
  | "on-deck";
export type PlayerMotion =
  | "idle"
  | "prepare"
  | "practice"
  | "adjust-helmet"
  | "settle"
  | "reset-stance"
  | "pitch"
  | "stretch"
  | "swing"
  | "miss"
  | "bunt"
  | "take"
  | "check"
  | "receive"
  | "block"
  | "lead"
  | "run"
  | "slide"
  | "field"
  | "catch"
  | "dive"
  | "jump"
  | "throw"
  | "tag"
  | "call"
  | "foul-call"
  | "celebrate"
  | "walk";

export interface BroadcastPlayer {
  id: string;
  name: string;
  number: number;
  team: 0 | 1;
  color: string;
  role: PlayerRole;
  position: Vec3;
  heading: number;
  handedness: "R" | "L";
  /** Named defensive slot, independent of current player's natural position. */
  slot?: string;
  /** 1-3 when occupying a base; 0 at the plate. */
  base?: number;
  /** Legacy occupancy without an authoritative player ID. Visual identity only. */
  anonymousRunner?: true;
}

/** Equipment centers in field meters. The rig solves wrist and elbow positions. */
export interface HandTargets {
  /** Shared bend and barrel tuck as the catcher throws across the right-hand box. */
  duck?: number;
  /** After the palms separate, the athlete acknowledges a teammate or the stands. */
  celebration?: "wave" | "pump" | "nod";
  /** Seconds from first step and barrel release in the original box. */
  boxExit?: {
    step: number;
    airborne: number;
    origin: Vec3;
    heading: number;
    finish: "swing" | "take" | "bunt" | "prepare";
  };
  /** Signed run-through distance from first, for the inside cleat plant. */
  throughFirst?: number;
  /** Distance from the bag to the secondary lead and metres into the sprint. */
  leadStep?: { base: number; length: number; drive: number };
  /** A standing arrival keeps its inside cleat on the pad through the turn. */
  arrival?: { base: number; turn: number };
  /** Signed route distance from a bag being rounded, not a stopping point. */
  corner?: { base: number; metres: number; heading: number };
  /** Shared pitch crossing and swing intent in the hitter's box. */
  hitting?: { location: Vec3; approach: "contact" | "drive" | "protect" };
  /** Contact around the barrel, independent of the pitch lane and swing effort. */
  barrel?: ContactShape | "glance";
  /** The moving root follows the leading wrist or cleat through arrival. */
  slide?: {
    style: "headfirst" | "feet-first";
    stride: number;
    onBag: boolean;
    hook?: boolean;
    settle?: { base: number; progress: number };
  };
  /** World-space feet and weight transfer on a throw down to a base. */
  pop?: {
    elbowLead: number;
    follow: number;
    load: number;
    stride: number;
    replace: number;
    angle: number;
    hip: number;
    /** Field X/Z and vertical lift above the resting sole. */
    lead: Vec3;
    trail: Vec3;
  };
  /** Hold the bat with one hand when approaching or leaving the box. */
  carryBat?: true;
  glove?: Vec3;
  throwing?: Vec3;
  /** Keep the wrist behind the ball through the cocking phase of a throw. */
  layback?: number;
  /** Forward travel of the throwing elbow as an outfielder turns through the throw. */
  outfieldDrive?: number;
  /** Weight on the bare palm while pushing off the grass. */
  brace?: number;
  squeeze?: number;
  /** Roll the fingers down to scoop or tag. */
  roll?: number;
  /** Tip the web toward the last rise of a rolling ball. */
  scoop?: number;
  /** Reach outside the throwing-side knee on a lateral pickup. */
  backhand?: number;
  /** Bend at the belt to lift a bunted ball off the grass. */
  barehand?: number;
  /** Incoming tangent relative to the stance at contact and receiving weight. */
  receive?: {
    direction: Vec3;
    weight: number;
    lowPitch?: number;
    style?: "toss" | "reach" | "tag";
  };
  /** Open bare hand shielding the pocket until it takes the relay. */
  guard?: number;
  /** Bare finger extension through a pickup or the follow-through of a throw. */
  flipOpen?: number;
  holding?: "glove" | "throwing";
}

/** Consecutive support points of the same cleat on a fielder's route. */
export interface Footprint {
  position: Vec3;
  heading: number;
  speed: number;
  side?: number;
  stance?: "ready" | "scoop" | "idle";
}

export interface PursuitStep {
  from: Footprint;
  to: Footprint;
  swing: number;
}

export interface PursuitSteps {
  /** Ground-ball approach, before the weight shifts to the throwing side. */
  infield?: boolean;
  /** Bring the throwing hand forward while charging a bunt. */
  barehand?: boolean;
  /** Weight of a low, glove-forward shuffle on an infield approach. */
  shuffle?: number;
  /** Bring the glove forward over the last stride toward a rolling ball. */
  roller?: number;
  /** Elapsed field milliseconds from the high catch and the two supports. */
  leap?: { ms: number; launch: Vec3; heading: number; landing: Vec3; plant: number };
  left: PursuitStep;
  right: PursuitStep;
  leftFirst: boolean;
  /** Bring the glove forward as a sprint turns into a low catch. */
  lowReach?: number;
  phase: number;
  reach: number;
  settle: number;
}

export interface AnimatedPlayer extends BroadcastPlayer {
  /** Only the actual runner taking off supplies the steal-camera subject. */
  attempt?: { phase: number; destination: number };
  /** Visible fielding cues only. The ball target is sampled at this frame. */
  defense?: {
    role: "pursuit" | "backup" | "cutoff" | "cover" | "read";
    /** Retain the pitching finish through the first step off the mound. */
    delivery?: { progress: number; weight: number; hands: HandTargets };
    track?: Vec3;
    /** Retain the chosen shoulder and final line of sight through the catch. */
    flight?: { shoulder: number; receive: number; approach?: Vec3 };
    /** Weight for locking onto the receiving target as the torso turns. */
    sight?: number;
    bag?: Vec3;
    stretch?: number;
    /** Position relative to receipt for a force, separate from steal tags. */
    force?: { base: number; phase: number; facing: number; direction: number; relay: boolean };
    /** World-space stance at receipt. The hips can turn over the planted cleats. */
    tagPlant?: { center: Vec3; heading: number; weight: number; recovery: number };
    ready?: number;
    signal?: number;
    wall?: boolean;
    /** Gait phase for a running catch while the arms receive the ball. */
    stride?: number;
    /** Fixed field positions let the body turn over the supporting shoe. */
    steps?: PursuitSteps;
    /** Incoming gait at this instant, resampled until both feet take the fielding load. */
    approach?: { stride: number; weight: number; blend: number };
    /** Metres travelled from the pickup towards the receiver. */
    returnStep?: number;
    /** The original pickup stance and signed turn toward the cutoff. */
    returnPivot?: { center: Vec3; facing: number; turn: number; gather: number };
    /** Footwork from a ground-ball pickup through the throwing follow-through. */
    infieldGather?: {
      plant: Vec3;
      facing: number;
      turn: number;
      gather: number;
      finish: number;
      sidearm: boolean;
    };
  };
  /** This path crosses the plate. Derived only from the official run delta. */
  runningHome?: boolean;
  motion: PlayerMotion;
  motionProgress: number;
  /** Shrink a stride to a planted stance when starting or stopping. */
  strideWeight?: number;
  facing: Vec3;
  hands?: HandTargets;
}

/** Compact, immutable projection of simulation data needed for presentation only. */
export interface BroadcastSnapshot {
  gameId?: string;
  teams: [string, string];
  teamLabels: [string, string];
  teamAbbreviations?: [string | undefined, string | undefined];
  pitcherPitchCount?: number;
  /** Outgoing pitcher during an inning-ending catch, before the camera switches sides. */
  completedHalfPitchCount?: number;
  pitchKey: number;
  inning: number;
  atBat: 0 | 1;
  outs: number;
  strikes: number;
  balls: number;
  score: [number, number];
  gameOver: boolean;
  defensiveShift: boolean;
  players: BroadcastPlayer[];
  /** Sideline participants stay out of the active lineup and base occupancy. */
  sideline?: BroadcastPlayer[];
  victoryLine?: BroadcastPlayer[];
  event?: ProjectedBroadcastEvent;
}

/** Source event, projected directly from its own before and after game states. */
export interface ProjectedBroadcastEvent {
  sequence: number;
  outcome: SimulationOutcome;
  substitutionRole?: SubstitutionRole;
  before: BroadcastSnapshot;
  after: BroadcastSnapshot;
}

export type PlayKind = SimulationOutcome["kind"] | "other";

export interface BroadcastPlay {
  eventKey: string;
  before: BroadcastSnapshot;
  after: BroadcastSnapshot;
  kind: PlayKind;
  pitchType?: PitchType;
  swung: boolean;
  /** Batted-ball shape from the actual simulation branch. */
  contact: ContactShape;
  bunt?: boolean;
  sacrificeBunt?: boolean;
  forceBase?: 1 | 2 | 3;
  halfChanged: boolean;
  walkOff: boolean;
  intentionalWalk: boolean;
  substitution?: Extract<SimulationOutcome, { kind: "substitution" }>;
  substitutionRole?: ProjectedBroadcastEvent["substitutionRole"];
  /** Target base 2 or 3 for an actually resolved steal attempt. */
  stealBase?: 2 | 3;
}

export interface BroadcastFrame {
  ball: Vec3;
  players: AnimatedPlayer[];
  phase: "pitch" | "contact" | "field" | "reset";
  transition?: FieldTransitionCue;
}

/** A visual sequence sampled on the presentation clock. Never another simulation event. */
export interface FieldTransition {
  kind: "pregame" | "changeover" | "next-batter" | "home-run" | "postgame";
  snapshot: BroadcastSnapshot;
  play?: BroadcastPlay;
  seventhInningStretch: boolean;
  extraInnings: boolean;
  /** Time for returning fielders and retiring players to clear their routes. */
  recoveryMs?: number;
  /** Per-actor gate delays in seconds, in each roster's original order. */
  gateDelays?: { leaving: number[]; entering: number[] };
  /** Actual last on-field positions, before the settled lineup replaces them. */
  source?: BroadcastFrame;
}

export interface FieldTransitionCue {
  kind: FieldTransition["kind"] | "substitution" | "shift";
  phase:
    | "establishing"
    | "lineup"
    | "leaving"
    | "stretch"
    | "entertainment"
    | "entering"
    | "celebration"
    | "handshake"
    | "final";
  /** Local fraction of this phase, stable when paused or seeking. */
  progress: number;
  /** Which half just ended, for alternate crowd views between innings. */
  halfIndex?: number;
  focus?: Vec3;
  substitution?: BroadcastPlay["substitutionRole"];
}
