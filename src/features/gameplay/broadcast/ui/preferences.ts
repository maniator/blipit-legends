export const VIEW_MODES = ["classic", "broadcast"] as const;
export const TIMES_OF_DAY = ["day", "sunset", "night"] as const;
export type TimeOfDay = (typeof TIMES_OF_DAY)[number];
export function timeOfDay(value: unknown): TimeOfDay {
  return TIMES_OF_DAY.find((period) => value === period) ?? "day";
}
export const GRAPHICS_QUALITIES = ["automatic", "low", "medium", "high", "ultra"] as const;
export const CAMERA_OPTIONS = [
  ["automatic", "Automatic broadcast"],
  ["pitching", "Center field"],
  ["home", "Behind home plate"],
  ["pitcher", "Behind the pitcher"],
  ["batter", "Batter close-up"],
  ["pitcher-close", "Pitcher close-up"],
  ["wide", "Wide stadium"],
  ["infield", "Infield"],
  ["outfield", "Outfield"],
  ["runner", "Base running"],
  ["overview", "Stadium overview"],
  ["free", "Free view"],
] as const;

export type ViewMode = (typeof VIEW_MODES)[number];
export type GraphicsQuality = (typeof GRAPHICS_QUALITIES)[number];
export type CameraMode = (typeof CAMERA_OPTIONS)[number][0];

export function viewMode(value: unknown): ViewMode {
  return value === "broadcast" ? "broadcast" : "classic";
}

export function graphicsQuality(value: unknown): GraphicsQuality {
  return GRAPHICS_QUALITIES.find((quality) => quality === value) ?? "automatic";
}

export function cameraMode(value: unknown): CameraMode {
  return CAMERA_OPTIONS.find(([camera]) => camera === value)?.[0] ?? "automatic";
}

export interface PlaybackState {
  speed: number;
  paused: boolean;
}

/** The original toggle values also migrate to the new independent volume settings. */
export function broadcastVolume(value: unknown): number {
  if (value === true) return 1;
  return typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : 0;
}
