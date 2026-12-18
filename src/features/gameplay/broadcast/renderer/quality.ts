import type { GraphicsQuality } from "@feat/gameplay/broadcast/ui/preferences";

export type { GraphicsQuality } from "@feat/gameplay/broadcast/ui/preferences";
export type ResolvedQuality = Exclude<GraphicsQuality, "automatic">;

interface DeviceInfo {
  coarsePointer: boolean;
  width: number;
}

export function resolveQuality(
  preference: GraphicsQuality,
  { coarsePointer, width }: DeviceInfo,
): ResolvedQuality {
  if (preference !== "automatic") return preference;
  return coarsePointer || width < 768 ? "medium" : "high";
}

const maxPixelRatio: Record<ResolvedQuality, number> = {
  low: 0.85,
  medium: 1.25,
  high: 1.5,
  ultra: 2,
};
const maxPixels: Record<ResolvedQuality, number> = {
  low: 550_000,
  medium: 1_100_000,
  high: 2_200_000,
  ultra: 3_500_000,
};

interface Dimensions {
  pixelRatio: number;
  width: number;
  height: number;
}

/** Pixel budget includes retina devices and large external displays. */
export function targetResolution(
  quality: ResolvedQuality,
  { width, height, pixelRatio }: Dimensions,
) {
  return Math.min(
    pixelRatio || 1,
    maxPixelRatio[quality],
    Math.sqrt(maxPixels[quality] / Math.max(1, width * height)),
  );
}

/** Adjust only after a sustained sample to avoid changing the framebuffer every frame. */
export class AdaptiveResolution {
  value: number;
  private samples = 0;
  private average = 0;
  private slowSamples = 0;
  private stableWindows = 0;

  constructor(
    private ceiling: number,
    private targetFps: number,
  ) {
    this.value = ceiling;
  }

  reset(ceiling: number) {
    this.ceiling = ceiling;
    this.value = ceiling;
    this.samples = 0;
    this.average = 0;
    this.slowSamples = 0;
    this.stableWindows = 0;
  }

  observe(elapsed: number): boolean {
    if (elapsed <= 0 || !Number.isFinite(elapsed)) return false;
    const budget = 1000 / this.targetFps;
    this.average += Math.min(500, elapsed);
    if (elapsed > budget * 1.25) this.slowSamples++;
    if (++this.samples < 40 && (this.samples < 8 || this.average < 2000)) return false;
    const previous = this.value;
    const mean = this.average / this.samples;
    const frequentlySlow = this.slowSamples >= Math.ceil(this.samples / 4);
    this.samples = this.average = this.slowSamples = 0;
    if (mean > budget * 1.25 && frequentlySlow) {
      // React promptly to sustained missed frame deadlines, not one large hitch.
      this.value = Math.max(Math.min(0.45, this.ceiling), this.value * 0.85);
      this.stableWindows = 0;
    } else if (mean <= budget * 1.08) {
      // The render loop intentionally caps at the target cadence. A faster-than-
      // budget mean is neither necessary nor usually observable. Recover slowly
      // only after three stable windows, with a dead band before degradation.
      if (++this.stableWindows >= 3) {
        this.value = Math.min(this.ceiling, this.value * 1.05);
        this.stableWindows = 0;
      }
    } else {
      this.stableWindows = 0;
    }
    return this.value !== previous;
  }
}

/** A device remaining under ~4 FPS after adaptive resolution has bottomed out
 * cannot reliably follow play. Isolated long frames do not trigger fallback. */
export class FrameViability {
  private slowTime = 0;

  observe(elapsed: number, atMinimumResolution: boolean): boolean {
    this.slowTime =
      atMinimumResolution && elapsed > 250 ? this.slowTime + Math.min(1500, elapsed) : 0;
    return this.slowTime < 15000;
  }
}
