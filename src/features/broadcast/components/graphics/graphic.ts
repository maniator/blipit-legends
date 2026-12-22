export type GraphicKind =
  | "pitch"
  | "play"
  | "homerun"
  | "roster"
  | "inning"
  | "due"
  | "matchup"
  | "career"
  | "title"
  | "lineup";

export interface BoardPlayer {
  /** Position, or place in the batting order. */
  lead: string;
  name: string;
  note: string | null;
}

/** Three short rows in place of text, for graphics that are really small tables. */
export type GraphicBoard =
  | { type: "teams"; teams: readonly [BoardPlayer, BoardPlayer] }
  | { type: "due"; players: BoardPlayer[] }
  /** `reading` is the third of the order being read out, if anyone is reading it. */
  | { type: "lineup"; players: BoardPlayer[]; reading: number | null }
  | {
      type: "innings";
      /** Which break this is, short: "Mid 3". */
      when: string;
      innings: number[];
      /** Null where that half has not been played. */
      runs: readonly [(number | null)[], (number | null)[]];
      totals: readonly [LineTotals, LineTotals];
    };

export interface LineTotals {
  runs: number;
  hits: number;
}

export interface GraphicPerson {
  role: string;
  name: string;
  /** Game line or other fact; null when there is nothing yet to report. */
  line: string | null;
}

/** One broadcast graphic. Every field is text the simulator's data supports. */
export interface BroadcastGraphic {
  id: string;
  kind: GraphicKind;
  /** Whose color it carries. */
  team: 0 | 1 | null;
  title: string;
  detail: string | null;
  people: GraphicPerson[];
  board?: GraphicBoard;
  /** Seconds on screen at realistic pacing. */
  hold: number;
  /** 0 filler, 1 useful, 2 must be seen. Faster pacing drops the low ones. */
  weight: 0 | 1 | 2;
}
