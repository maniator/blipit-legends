/** Below 25 frames a second movement visibly stutters. */
const SLOW_MS = 40;
const FREEZE_MS = 200;
/** Browsers draw a covered window about once a second. */
const COVERED_MS = 900;
/** The device was asleep. */
const ASLEEP_MS = 10_000;

export interface Smoothness {
  watch_seconds: number;
  fps?: number;
  slow_percent?: number;
  freezes?: number;
}

/** Counts frames and how long they took. Costs a few additions per frame and keeps no list. */
export class FrameMeter {
  private last: number | null = null;
  private watched = 0;
  private measured = 0;
  private frames = 0;
  private slow = 0;
  private freezes = 0;
  /** A long gap right after smooth drawing: a freeze if the next frame comes promptly. */
  private suspect = 0;
  private smooth = false;

  get seconds(): number {
    return this.watched / 1000;
  }

  frame(now: number): void {
    const gap = this.last === null ? 0 : now - this.last;
    this.last = now;
    if (gap <= 0) return;
    if (gap >= COVERED_MS) {
      this.suspect = this.smooth && gap < ASLEEP_MS ? gap : 0;
      this.smooth = false;
      return;
    }
    this.smooth = true;
    if (this.suspect) this.count(this.suspect);
    this.suspect = 0;
    this.count(gap);
  }

  /**
   * A frame drawn for the pop-out window. The browser decides how often those come, so they
   * count as time but say nothing about the device.
   */
  glance(now: number): void {
    const gap = this.last === null ? 0 : now - this.last;
    this.interrupt();
    this.last = now;
    if (gap > 0 && gap < ASLEEP_MS) this.watched += gap;
  }

  private count(gap: number): void {
    this.watched += gap;
    this.measured += gap;
    this.frames++;
    if (gap > SLOW_MS) this.slow++;
    if (gap >= FREEZE_MS) this.freezes++;
  }

  /** The picture is out of sight, so the time until the next frame means nothing. */
  interrupt(): void {
    this.last = null;
    this.suspect = 0;
    this.smooth = false;
  }

  /** What happened since the last call. */
  take(): Smoothness {
    const { frames, measured, slow, freezes } = this;
    const watch_seconds = Math.round(this.seconds);
    this.watched = this.measured = this.frames = this.slow = this.freezes = 0;
    if (!frames) return { watch_seconds };
    return {
      watch_seconds,
      fps: Math.round((frames * 1000) / measured),
      slow_percent: Math.round((slow / frames) * 100),
      freezes,
    };
  }
}
