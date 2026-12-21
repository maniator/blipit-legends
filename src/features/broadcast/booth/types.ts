import type { BattedDirection, BoothBeat } from "@feat/broadcast/timeline/types";
import type { PlayEvent, State } from "@feat/gameplay/context/index";

export type Announcer = "play_by_play" | "color";
export type CommentaryStyle = "television" | "radio";
export type Energy = "calm" | "engaged" | "excited" | "electric";

export interface BoothLine {
  speaker: Announcer;
  text: string;
  energy: Energy;
  /** Higher survives when time is short; result calls outrank color. */
  priority: number;
}

export interface BoothRequest {
  beat: BoothBeat;
  /** The play being shown. Lines for beats before `result` must not hint at its outcome. */
  event: PlayEvent;
  /** What the audience already knows. */
  presented: State;
  /** Seconds before the next beat that must not be talked over. */
  available: number;
  style: CommentaryStyle;
  /** 0–1. */
  significance: number;
  /** Where the play script sends the ball, so words and pictures agree. */
  ball?: BattedDirection;
}

/** Writes commentary from typed facts. Same inputs and history always give the same words. */
export interface CommentaryWriter {
  write(request: BoothRequest): BoothLine[];
  /** New game or restored save. */
  reset(state: State): void;
}

export type VoiceEngineKind = "neural" | "device" | "silent";

export interface VoiceEngine {
  readonly kind: VoiceEngineKind;
  /** Prepare audio ahead of time. Must be cancellable and must never throw. */
  prepare(line: BoothLine, signal: AbortSignal): Promise<void>;
  /** Resolves when the line has finished or been cancelled. */
  speak(line: BoothLine, signal: AbortSignal): Promise<void>;
  setPaused(paused: boolean): void;
  setVolume(volume: number): void;
  dispose(): void;
}
