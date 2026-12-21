const WINDOW = 45;
const SLOW = 1 / 38;
const QUICK = 1 / 57;
const FLOOR = 0.7;

/** Trades resolution for smoothness when a device falls behind, and earns it back slowly. */
export class FrameGovernor {
  ratio: number;
  private samples: number[] = [];
  private quickWindows = 0;

  constructor(
    private readonly max: number,
    private readonly apply: (ratio: number) => void,
  ) {
    this.ratio = max;
  }

  sample(seconds: number): void {
    // Gaps this long are tab switches or loading, not rendering cost.
    if (seconds > 0.4) return;
    this.samples.push(seconds);
    if (this.samples.length < WINDOW) return;
    const median = [...this.samples].sort((a, b) => a - b)[WINDOW >> 1];
    this.samples = [];
    this.quickWindows = median < QUICK ? this.quickWindows + 1 : 0;
    let next = this.ratio;
    if (median > SLOW) next = Math.max(FLOOR, this.ratio * 0.82);
    else if (this.quickWindows >= 8) next = Math.min(this.max, this.ratio * 1.1);
    if (next === this.ratio) return;
    this.quickWindows = 0;
    this.ratio = next;
    this.apply(next);
  }
}
