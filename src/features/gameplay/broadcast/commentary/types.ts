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
  analysis?: string;
  energy: "calm" | "normal" | "excited";
  delayMs: number;
}
