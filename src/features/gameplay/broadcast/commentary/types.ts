import type { Clip } from "./voiceBank";

/** Speech delivery needs only the selected lines, independent of game state. */
export interface CommentaryPlan {
  call: string;
  recordings?: { call: Clip; analysis?: Clip };
  analysis?: string;
  energy: "calm" | "normal" | "excited";
  delayMs: number;
}
