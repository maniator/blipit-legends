/** Speech delivery needs only the selected lines, independent of game state. */
export interface CommentaryPlan {
  call: string;
  analysis?: string;
  energy: "calm" | "normal" | "excited";
  delayMs: number;
}
