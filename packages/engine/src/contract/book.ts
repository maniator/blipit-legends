import type { BatterResult } from "./game";
import type { FieldSpot, PlayerId, Side } from "./people";
import type { AskKind, DecidedBy, ManagerSettings, Strategy } from "./seats";

export interface BatterLine {
  pa: number;
  ab: number;
  r: number;
  h: number;
  doubles: number;
  triples: number;
  hr: number;
  rbi: number;
  bb: number;
  ibb: number;
  hbp: number;
  so: number;
  sb: number;
  cs: number;
  sf: number;
  sh: number;
}

export interface PitcherLine {
  outs: number;
  bf: number;
  pitches: number;
  strikes: number;
  h: number;
  r: number;
  er: number;
  hr: number;
  bb: number;
  ibb: number;
  hbp: number;
  so: number;
  /** Runners on base when this pitcher came in, and how many of them scored. */
  inherited: number;
  inheritedScored: number;
  /** Runs ahead, or behind if negative, on coming in. */
  cameInWith: number;
  /** Came in ahead and gave the lead up. */
  lostLead: boolean;
  decision: "win" | "loss" | "save" | "hold" | "blownSave" | null;
}

export interface FielderLine {
  putouts: number;
  assists: number;
  errors: number;
}

/** One line of the play list. Wording belongs to the screens. */
export interface PlayNote {
  /** Number of the event it was made from. */
  n: number;
  inning: number;
  batting: Side;
  batter: PlayerId;
  pitcher: PlayerId;
  /** Null for a steal, a wild pitch and the like, with the batter still up. */
  result: BatterResult | null;
  fieldedBy: FieldSpot | null;
  outs: number;
  runs: number;
  steal: boolean | null;
  away: "wildPitch" | "passedBall" | null;
  score: [number, number];
}

export type DecisionNote = { n: number; inning: number; side: Side } & (
  | { kind: AskKind; by: DecidedBy; value: unknown; chance: number | null }
  | {
      kind: "change";
      out: PlayerId;
      in: PlayerId;
      as: "bat" | "run" | "field" | "pitch";
      by: "person" | "computer";
    }
  | { kind: "strategy"; value: Strategy; by: "person" | "computer" }
  | { kind: "shiftOrder"; on: boolean; by: "person" }
  | { kind: "settings"; value: Partial<ManagerSettings>; by: "person" }
);

export interface TeamBook {
  /** Runs by inning. A half inning that wasn't played has no entry. */
  line: number[];
  runs: number;
  hits: number;
  errors: number;
  leftOnBase: number;
  /** Everyone who held each of the nine spots in the order, first one first. */
  order: PlayerId[][];
  /** Everyone who threw a pitch, in turn. Empty until the team has been in the field. */
  mound: PlayerId[];
  batters: Record<PlayerId, BatterLine>;
  pitchers: Record<PlayerId, PitcherLine>;
  fielders: Record<PlayerId, FielderLine>;
}

/** Everything written down about one game. Made from the events and nothing else. */
export interface Book {
  /** Number of the next event it expects, so nothing is counted twice. */
  next: number;
  teams: [TeamBook, TeamBook];
  innings: number;
  over: boolean;
  walkOff: boolean;
  plays: PlayNote[];
  decisions: DecisionNote[];
  /** Kept while the game is on: where things stand, and who would win and lose it now. */
  now: {
    inning: number;
    batting: Side;
    /** No pitch yet in this half inning. */
    fresh: boolean;
    onBase: PlayerId[];
    /** Batters who have come up and neither scored nor been put out this half inning. */
    left: number;
    toWin: PlayerId | null;
    toLose: PlayerId | null;
  };
}
