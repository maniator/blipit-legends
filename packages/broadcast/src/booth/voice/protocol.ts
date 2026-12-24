import type { Announcer, Energy } from "@feat/broadcast/booth/types";

export interface SpeechJob {
  text: string;
  speaker: Announcer;
  energy: Energy;
}

export type ToWorker =
  | { type: "init"; files: Record<string, Blob>; threads: number }
  | { type: "speak"; job: SpeechJob };

export type FromWorker =
  | { type: "ready" }
  | { type: "failed"; message: string }
  /** Null when the line could not be made. */
  | { type: "clip"; samples: Float32Array | null };
