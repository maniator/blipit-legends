import type { Pairing } from "./personalities";
import type { Clip } from "./voiceBank";

export type Role = "lead" | "analyst";
/** Empty selects the booth default. Otherwise this is a chosen device voice URI. */
export type Announcers = Record<Role, { voice: string; level: number }>;

/** Speech delivery needs only the selected lines, independent of game state. */
export interface CommentaryPlan {
  call: string;
  recordings?: { call: Clip; analysis?: Clip; detail?: string; follow?: Clip; prompt?: Clip };
  /** Runs only after the audience has heard both speakers finish. */
  afterReply?: () => void;
  handoffMs?: number;
  /** Maximum time from the reveal through the reply. Does not schedule the next pitch. */
  exchangeMs?: number;
  analysis?: string;
  energy: "calm" | "normal" | "excited";
  delayMs: number;
}

export type Topic = "patience" | "protect" | "traffic" | "run";
export interface Remark {
  pairing: Pairing;
  topic: Topic;
  inning: number;
  batting: 0 | 1;
  batterId: string;
  pitcherId: string;
  pitch: number;
}

/** Per-game memory. Only a completed exchange earns a callback. */
export interface Conversation {
  stolenSecond?: { game?: string; inning: number; batting: 0 | 1; runner: string; pitch: number };
  flyAtThird?: {
    game?: string;
    inning: number;
    batting: 0 | 1;
    runner: string;
    batter: string;
    outs: number;
    pitch: number;
    pairing: Pairing;
  };
  last?: Remark;
  discussed?: Set<Topic>;
  observations?: Set<Clip>;
  asidePitch?: number;
  earlierWalk?: Remark;
}
