export type GraphicKind = "pitch" | "play" | "homerun" | "roster" | "inning" | "matchup" | "moment";

export interface GraphicPerson {
  role: string;
  name: string;
  /** Game line or other fact; null when there is nothing yet to report. */
  line: string | null;
  /** Most recent plate appearance seen in this session. */
  last?: string;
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
  /** Seconds on screen at realistic pacing. */
  hold: number;
  /** 0 filler, 1 useful, 2 must be seen. Faster pacing drops the low ones. */
  weight: 0 | 1 | 2;
}
