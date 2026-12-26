const WINDOW = 45;
/** Below about 27 frames a second the picture visibly stutters. */
const SLOW = 1 / 27;
const QUICK = 1 / 50;
const STEP = 0.85;

/**
 * Trades a little resolution for smoothness when a device falls behind, and earns it back.
 * It never goes below `min`: a blurred picture is worse than a few lost frames. If a cut does not
 * help, the frame rate is limited by something else (battery saver, a slow display), so the
 * sharpness is given straight back and left alone.
 */
export class FrameGovernor {
  ratio: number;
  private samples: number[] = [];
  private quickWindows = 0;
  private beforeCut: { median: number; ratio: number } | null = null;
  private givenUp = false;

  constructor(
    private readonly limits: { min: number; max: number },
    private readonly apply: (ratio: number) => void,
  ) {
    this.ratio = limits.max;
  }

  private set(ratio: number): void {
    if (ratio === this.ratio) return;
    this.ratio = ratio;
    this.quickWindows = 0;
    this.apply(ratio);
  }

  sample(seconds: number): void {
    // Gaps this long are tab switches or loading, not rendering cost.
    if (seconds > 0.4) return;
    this.samples.push(seconds);
    if (this.samples.length < WINDOW) return;
    const median = [...this.samples].sort((a, b) => a - b)[WINDOW >> 1];
    this.samples = [];
    const cut = this.beforeCut;
    this.beforeCut = null;
    if (cut && median > cut.median * 0.94) {
      this.givenUp = true;
      this.set(cut.ratio);
      return;
    }
    this.quickWindows = median < QUICK ? this.quickWindows + 1 : 0;
    if (median > SLOW && !this.givenUp && this.ratio > this.limits.min) {
      this.beforeCut = { median, ratio: this.ratio };
      this.set(Math.max(this.limits.min, this.ratio * STEP));
    } else if (this.quickWindows >= 6) {
      this.set(Math.min(this.limits.max, this.ratio / STEP));
    }
  }
}
