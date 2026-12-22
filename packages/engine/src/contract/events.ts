import type {
  BatterResult,
  Call,
  CheckedSwing,
  Effort,
  Foul,
  Game,
  Launch,
  OutMade,
  PitchFlight,
  Ruling,
  Situation,
  Track,
} from "./game";
import type { Bag, FieldSpot, PlayerId, Side } from "./people";
import type {
  AskKind,
  DecidedBy,
  GroundSpot,
  Order,
  Question,
  Seat,
  Strategy,
  SwingAnswer,
  ThrowTo,
  Why,
} from "./seats";

export type RefusalReason =
  | "noSuchQuestion"
  | "notAnOption"
  | "notInGame"
  | "alreadyUsed"
  /** A bench player can't take the mound from the field; that takes a reliever. */
  | "notAPitcher"
  | "ballIsLive"
  | "ballIsDead"
  | "seatNotHeld"
  | "gameOver";

/** What moving a game on gives back. */
export interface Advance {
  game: Game;
  events: GameEvent[];
}

/** One recorded fact. Screens, the picture, stats and saves all read these and nothing else. */
export type GameEvent = { n: number; pitchNo: number } & EventBody;

export type EventBody =
  | { type: "gameStart" }
  | { type: "halfStart"; inning: number; batting: Side; runnerOnSecond: PlayerId | null }
  | { type: "asked"; question: Question }
  | {
      type: "decided";
      seat: Seat;
      kind: AskKind;
      by: DecidedBy;
      value: unknown;
      /** Chance of success the seat was shown or worked out, if there was one. */
      chance: number | null;
    }
  | { type: "ordered"; order: Order }
  | { type: "refused"; reason: RefusalReason; order: Order | null }
  /** One player takes another's place. `as` is what for. */
  | {
      type: "changed";
      side: Side;
      out: PlayerId;
      in: PlayerId;
      as: "bat" | "run" | "field" | "pitch";
      by: "person" | "computer";
      /** A pitcher who leaves the mound but bats on, as the designated hitter. */
      stays: boolean;
    }
  /** The computer changed its team's strategy. A person's change is an `ordered` event. */
  | { type: "strategy"; side: Side; value: Strategy }
  | { type: "seat"; seat: Seat; holder: "person" | "computer" }
  | { type: "pitch"; pitcher: PlayerId; batter: PlayerId; flight: PitchFlight }
  /** What the batter did with it, for every pitch, right before the call or the contact. */
  | { type: "swing"; batter: PlayerId; answer: SwingAnswer }
  | {
      type: "call";
      call: Call;
      /** Balls and strikes before the pitch. */
      count: { balls: number; strikes: number };
      /** False when the umpire missed a taken pitch. */
      correct: boolean;
      check: CheckedSwing | null;
      /** Set for a foul, a foul tip, and an out on a ball caught in foul ground. */
      foul: Foul | null;
    }
  | { type: "contact"; batter: PlayerId; launch: Launch }
  | { type: "going"; runner: PlayerId; to: Bag }
  | { type: "infieldFly" }
  | { type: "fielded"; by: PlayerId; inAir: boolean; effort: Effort; tick: number }
  | { type: "misplayed"; by: PlayerId; how: "drop" | "throw"; effort: Effort; tick: number }
  /** A dive or a leap that came up empty. Never an error. */
  | { type: "missed"; by: PlayerId; how: "dive" | "leap"; tick: number }
  /** A runner or a fielder chose something that isn't routine. */
  | {
      type: "chose";
      by: PlayerId;
      what: "advance" | "throw" | "dive" | "leap";
      why: Why;
      tick: number;
    }
  | { type: "threw"; by: PlayerId; to: ThrowTo; tick: number }
  | { type: "touched"; runner: PlayerId; bag: Bag; tick: number }
  | { type: "out"; out: OutMade }
  | { type: "ballOver"; how: "fence" | "bounce" | "foul"; tick: number }
  /** The last-resort stop: a play ran too long and runners were sent to their bags. */
  | { type: "stopped"; tick: number }
  | {
      type: "playOver";
      batting: Side;
      batter: PlayerId;
      pitcher: PlayerId;
      ruling: Ruling;
      /** Who picked up a ball in play first, for "grounds out to short". */
      fieldedBy: FieldSpot | null;
      steal: { runner: PlayerId; to: Bag; safe: boolean } | null;
      /** A pitch that got away. */
      away: "wildPitch" | "passedBall" | null;
      errors: PlayerId[];
      launch: Launch | null;
      /** Where the batted ball came down, or would have had nobody caught it. */
      landing: GroundSpot | null;
      track: Track | null;
      /** Score, outs, count and bases right after the play. */
      after: Pick<Situation, "score" | "outs" | "balls" | "strikes" | "bases">;
    }
  | { type: "halfEnd"; inning: number; batting: Side }
  | { type: "gameEnd"; score: [number, number]; walkOff: boolean };

export type EventOf<T extends EventBody["type"]> = Extract<GameEvent, { type: T }>;
export type { BatterResult };
