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
  }

  observe(elapsed: number): boolean {
    if (elapsed <= 0 || !Number.isFinite(elapsed)) return false;
    this.average += Math.min(500, elapsed);
    if (++this.samples < 40 && (this.samples < 8 || this.average < 2000)) return false;
    const previous = this.value;
    const mean = this.average / this.samples;
    this.samples = this.average = 0;
    const budget = 1000 / this.targetFps;
    if (mean > budget * 1.25) {
      this.value = Math.max(Math.min(0.45, this.ceiling), this.value * 0.85);
    } else if (mean < budget * 0.85) {
      this.value = Math.min(this.ceiling, this.value * 1.05);
    }
    return Math.abs(this.value - previous) > 0.01;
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
