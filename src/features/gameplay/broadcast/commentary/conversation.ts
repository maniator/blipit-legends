import type { Pairing } from "./personalities";

type Topic = "patience" | "protect" | "traffic" | "run" | "fresh";
interface Remark {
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
  last?: Remark;
  discussed?: Set<Topic>;
}
