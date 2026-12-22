import type { PlayScript } from "@feat/broadcast/timeline/types";

/** Seconds the eyes stay shut, and then take to open. */
const SHUT = 0.1;
const OPENS = 0.35;

/**
 * Somebody in a seat has no other picture to cut to when a shorter game skips ahead. They blink,
 * and when they look again everybody is farther along.
 */
export class Blink {
  private script: PlayScript | null = null;
  private since = -Infinity;

  /** How much light gets in, 0 to 1. `now` is in seconds and goes on while a game is paused. */
  light(script: PlayScript | null, now: number): number {
    if (script !== this.script) {
      this.script = script;
      this.since = script?.skips ? now : -Infinity;
    }
    const k = Math.min(1, Math.max(0, (now - this.since - SHUT) / OPENS));
    return k * k * (3 - 2 * k);
  }
}
