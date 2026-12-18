import type { NeuralRequest } from "../neural";

export const PACK_CACHE = "blipit-neural-voices-v1";
export const WORKER_CACHE = "blipit-neural-runtime-v1";
export const SAMPLE_RATE = 24000;
export const PACK_BYTES = 61273626;
export const PACK_MIB = Math.ceil(PACK_BYTES / 1024 ** 2);
export const voices = { lead: "Bruno", analyst: "Luna", pa: "Rosie" };

export type Line = Omit<NeuralRequest, "signal">;
export type Message =
  | { type: "open"; download: boolean }
  | { type: "render"; id: number; line: Line };
export type Reply =
  | { type: "progress"; percent: number }
  | { type: "ready" }
  | { type: "failed"; reason: "storage" | "unavailable" }
  | { type: "result"; id: number; samples?: Float32Array<ArrayBuffer> };
