import type { BattedDirection, BoothBeat } from "@blipit/scene3d/timeline/types";
import type { CloseLook } from "@feat/broadcast/closePitch/closeLook";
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
  /** Answers the line before it, so it is only worth saying if that line was heard. */
  reply?: boolean;
  /** Tells what is just beginning. Left out if it can't start within this many ms of its cue. */
  within?: number;
  /** Recordings that say exactly these words, in order. Without them the line is synthesized. */
  clips?: string[];
  /**
   * Say it with the studio voice even in a recorded game. Used when the recordings have no line
   * for this play, and silence would be worse than a second voice for one sentence.
   */
  unrecorded?: boolean;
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
  /** The next hitter's introduction comes right after this and tells how many are out. */
  outsFollow?: boolean;
  /** Where the play script sends the ball, so words and pictures agree. */
  ball?: BattedDirection;
  /** What the two made of a close pitch. Only once the umpire's call is public. */
  close?: CloseLook;
  /** The close pitch is about to be shown again, and there will be time to discuss it then. */
  shownAgain?: boolean;
}

/** Writes commentary from typed facts. Same inputs and history always give the same words. */
export interface CommentaryWriter {
  write(request: BoothRequest): BoothLine[];
  /** These words have come on the air. What was only written, nobody has heard. */
  aired?(beat: BoothBeat): void;
  /** New game or restored save. */
  reset(state: State): void;
}

export type VoiceEngineKind = "recorded" | "neural" | "device" | "silent";

export interface VoiceEngine {
  readonly kind: VoiceEngineKind;
  /** Resolves once a line spoken now would be heard: voices loaded and sound allowed. */
  whenReady(signal: AbortSignal): Promise<void>;
  /** Prepare audio ahead of time. Must be cancellable and must never throw. */
  prepare(line: BoothLine, signal: AbortSignal): Promise<void>;
  /**
   * Resolves when the line has finished or been cancelled. False if the audience never heard
   * it, because it was late, blocked or cut off. A muted booth counts as heard.
   */
  speak(line: BoothLine, signal: AbortSignal): Promise<boolean>;
  setPaused(paused: boolean): void;
  setVolume(volume: number): void;
  dispose(): void;
}
