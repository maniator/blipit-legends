import type { Bag, PlayerId, Side } from "./people";

/** The place where decisions for one manager or one player are made. */
export type Seat = { side: Side; role: "manager" } | { side: Side; role: "player"; id: PlayerId };

/** A spot at the plate. The strike zone runs from -1 to 1 both ways; x grows toward first base. */
export interface PlateSpot {
  x: number;
  y: number;
}

/** A spot on the field in metres: x toward the first-base side, z negative toward center field. */
export type GroundSpot = readonly [x: number, z: number];

/** "fastball" is the four-seam one. A slider may also be what is now called a sweeper. */
export type PitchKind =
  | "fastball"
  | "sinker"
  | "cutter"
  | "slider"
  | "curveball"
  | "changeup"
  | "splitter";
export type Strategy = "balanced" | "aggressive" | "patient" | "contact" | "power";

export type SwingAnswer =
  | { swing: false }
  /** `at` is seconds after release; `aim` is where the barrel goes. */
  | { swing: true; at: number; aim: PlateSpot }
  | { swing: "bunt" };

export type PitchOrder = "take" | "swing" | "protect" | "bunt" | null;

/** Where a throw goes: to whoever covers a bag, or to a teammate such as a relay man. */
export type ThrowTo = Bag | PlayerId;

export type FieldIntent =
  | { do: "hold" }
  | { do: "go"; to: GroundSpot }
  | { do: "cover"; bag: Bag }
  | { do: "throw"; to: ThrowTo; why?: Why }
  /** Flat out toward a spot, for a ball that can't be reached standing. */
  | { do: "dive"; to: GroundSpot; why?: Why }
  /** Straight up, for a ball just overhead. */
  | { do: "leap"; why?: Why };

export type RunIntent = { do: "hold" } | { do: "advance"; why?: Why } | { do: "retreat" };

/** Why a player did something that isn't routine. It becomes a `chose` event. */
export interface Why {
  reason: "extraBase" | "tagUp" | "throwHome" | "leadRunner" | "dive" | "leap";
  /** Chance of success as the player saw it, 0 to 1, or null when only time was compared. */
  chance: number | null;
  /** What the player would have done otherwise. */
  instead: string;
}

/**
 * Everything a seat can be asked: what it is told, and the shape of its answer.
 * A new decision is a new line here; nothing else about seats changes.
 */
export interface AskMap {
  // Manager, asked once between pitches
  steal: { context: { runner: PlayerId; to: Bag; chance: number }; answer: "go" | "hold" };
  bunt: { context: { batter: PlayerId }; answer: "bunt" | "swingAway" };
  count30: { context: { batter: PlayerId }; answer: "take" | "swing" | "noOrder" };
  count02: { context: { batter: PlayerId }; answer: "protect" | "normal" };
  intentionalWalk: { context: { batter: PlayerId }; answer: "walk" | "pitch" };
  pinchHitter: {
    context: { batter: PlayerId; bench: PlayerId[] };
    /** `style` alone is how the batter who is up should hit; with `send`, how the new one should. */
    answer: { send: PlayerId; style?: Strategy } | { style: Strategy } | "stay";
  };
  shift: { context: { batter: PlayerId }; answer: "shift" | "normal" };
  // One player, asked once at a moment of the pitch
  pitch: {
    /** `kinds` is what this pitcher knows how to throw; an answer with another kind is refused. */
    context: { batter: PlayerId; kinds: PitchKind[] };
    answer: { kind: PitchKind; target: PlateSpot };
  };
  swing: {
    /** What a batter can see on the way in, not where the pitch will end up. */
    context: {
      kind: PitchKind;
      seen: PlateSpot;
      arrives: number;
      balls: number;
      strikes: number;
      /** The manager's sign. A person at bat may do something else. */
      sign: PitchOrder;
    };
    answer: SwingAnswer;
  };
}
export type AskKind = keyof AskMap;

export type Question = {
  [K in AskKind]: {
    id: string;
    kind: K;
    seat: Seat;
    context: AskMap[K]["context"];
    /** What no answer means. Always "do nothing", never the computer's choice. */
    ifSilent: AskMap[K]["answer"];
  };
}[AskKind];

export type QuestionOf<K extends AskKind> = Extract<Question, { kind: K }>;

/** Who made a decision. `timeout` and `skip` both use the question's `ifSilent`. */
export type DecidedBy = "person" | "skip" | "timeout" | "computer";

export type Answer =
  | { question: string; by: "person"; value: AskMap[AskKind]["answer"] }
  | { question: string; by: "skip" | "timeout" };

/** What a manager allows, for a person's prompts and for the computer alike. */
export interface ManagerSettings {
  steal: boolean;
  bunt: boolean;
  intentionalWalk: boolean;
  pinchHitter: boolean;
  shift: boolean;
  /** Lowest chance, 0 to 1, at which a person is asked about a steal. */
  stealAt: number;
  /** Lowest chance at which the computer thinks of one. Above `stealAt` it counts as `stealAt`. */
  computerStealAt: number;
  /** How soon the computer changes pitchers, 0 (late) to 1 (early). */
  quickHook: number;
}

/** Things a seat does without being asked. Applied at the next legal moment, or refused. */
export type Order =
  | { do: "substitute"; side: Side; out: PlayerId; in: PlayerId }
  | { do: "changePitcher"; side: Side; in: PlayerId }
  | { do: "strategy"; side: Side; value: Strategy }
  | { do: "shift"; side: Side; on: boolean }
  | { do: "settings"; side: Side; value: Partial<ManagerSettings> }
  /** A person sits down in a seat, or leaves it to the computer. Allowed at any moment. */
  | { do: "takeSeat"; seat: Seat }
  | { do: "leaveSeat"; seat: Seat }
  /** Steady control of one player while the ball is live. The latest one holds. */
  | { do: "field"; side: Side; id: PlayerId; intent: FieldIntent }
  | { do: "run"; side: Side; id: PlayerId; intent: RunIntent };
