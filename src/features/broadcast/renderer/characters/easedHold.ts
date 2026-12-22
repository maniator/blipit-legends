import type { BatCarry } from "@feat/broadcast/renderer/types";

import type { Hold } from "./rig";

/** Seconds in which fingers close around a handle or come off it. */
const CLOSES = 0.13;
/** Degrees a second at which fingers follow a bat that turns in them. */
const FOLLOWS = 420;

/** One hand's hold on a bat, which takes a moment to close and to let go, as fingers do. */
export class EasedHold implements Hold {
  lean = 0;
  share = 0;
  private at: number | null = null;

  /** Goes toward a hold, or away from the last one if the hand has none now. */
  toward(wanted: Hold | null, carry?: BatCarry): Hold {
    const share = wanted?.share ?? 0;
    // Each play starts its own clock, and a longer leap in time starts afresh.
    const passed =
      !carry || this.at === null ? Infinity : carry.time < this.at ? 1 / 30 : carry.time - this.at;
    this.at = carry?.time ?? null;
    const free = this.share < 0.05 || passed > 0.5;
    if (wanted && wanted.share > 0) {
      const turn = free ? Infinity : passed * FOLLOWS;
      this.lean += Math.min(turn, Math.max(-turn, wanted.lean - this.lean));
    }
    const most = passed > 0.5 ? 1 : passed / CLOSES;
    this.share += Math.min(most, Math.max(-most, share - this.share));
    return this;
  }
}
