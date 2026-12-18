import type { AudienceBeat } from "./audience";
import type { MusicCue } from "./musicCue";

export type BroadcastCue =
  | "anticipation"
  | "park"
  | "dugout"
  | "out"
  | "strike"
  | "safe"
  | "bat"
  | "backstop"
  | "glove"
  | "cheer"
  | "groan"
  | "applause"
  | "gasp"
  | "run"
  | "slide";

export interface BroadcastVolumes {
  /** The crowd and its reactions. Older callers omit this and use ambience. */
  crowd?: number;
  /** Ballpark organ, independent of the stadium bed and menu soundtrack. */
  music?: number;
  ambience: number;
  effects: number;
}

export interface MixVolumes {
  crowd: number;
  music: number;
  ambience: number;
  effects: number;
}

export interface BroadcastAudioOptions {
  /** Read the existing narration service; never delay it for sound effects. */
  isCommentaryPending?: () => boolean;
}

export interface CueOptions {
  /** Optional screen-space stereo position, -1 (left) to +1 (right). */
  pan?: number;
  strength?: number;
  /** Deterministic cadence of the visible running play. */
  stride?: number;
  slide?: "headfirst" | "feet-first" | "hook";
  /** Only after the home team visibly ties, takes the lead or wins. */
  celebration?: "rally" | "walk-off";
}

export interface BroadcastAudio {
  setVolumes(volumes: BroadcastVolumes): void;
  setPaused(paused: boolean, options?: { finishCues: boolean }): void;
  clearCues(): void;
  /** Returns seconds remaining in the current performance, zero if silent. */
  music?(cue?: MusicCue): number;
  audience?(): AudienceBeat | undefined;
  cue(cue: BroadcastCue, options?: CueOptions): void;
  dispose(): void;
}

export type Sound = BroadcastCue | "crowd" | "stadium";

export const REACTIONS: BroadcastCue[] = ["cheer", "groan", "applause", "gasp", "anticipation"];
export const FIELD: BroadcastCue[] = ["park", "dugout"];
export const CALLS: BroadcastCue[] = ["strike", "safe", "out"];
export const EFFECTS: BroadcastCue[] = ["bat", "glove", "backstop", "run", "slide"];

export const clamp = (value: number): number =>
  Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;

export function normalizeVolumes(next: BroadcastVolumes): MixVolumes {
  return {
    crowd: clamp(next.crowd ?? next.ambience),
    music: clamp(next.music ?? 0),
    ambience: next.crowd === undefined ? 0 : clamp(next.ambience),
    effects: clamp(next.effects),
  };
}
