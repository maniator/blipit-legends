import type { QualityLevel, TimeOfDay } from "@blipit/scene3d/renderer/types";
import type { Pacing } from "@blipit/scene3d/timeline/types";
import type { AnnouncerChoice, CameraChoice, QualityChoice } from "@feat/broadcast/components/settings"; // prettier-ignore
import type { GameView } from "@feat/broadcast/components/ViewSwitcher";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { sendEvent } from "@shared/utils/analytics";

export type FailureReason = "download" | "graphics_lost" | "crash";
export type DownloadStep = "started" | "finished" | "failed" | "stopped";

/** What the viewer can choose, by the names used in the reports. */
export interface ViewerChoices {
  camera: CameraChoice;
  pace: Pacing;
  picture: QualityChoice;
  announcers: AnnouncerChoice;
  captions: "on" | "off";
  full_screen: "on" | "off";
  pop_out: "on" | "off";
  manager: "on" | "off";
}

/**
 * Every event 3D Broadcast reports. To add one, add it here with exact values, never `string`,
 * so that nothing personal can be passed, and list it in docs/broadcast/analytics.md.
 */
export type BroadcastEvents = {
  /** Someone switched between Classic and 3D, before or during a game. */
  game_view_chosen: { view: GameView; place: "setup" | "game" };
  /** This device cannot show 3D at all. At most once per page load. */
  broadcast_unsupported: Record<never, never>;
  /** 3D started loading. */
  broadcast_opened: Record<never, never>;
  /** The picture appeared. */
  broadcast_ready: Omit<ViewerChoices, "full_screen" | "pop_out"> & {
    /** `first` when 3D was opened, `again` after a change that rebuilds the park. */
    load: "first" | "again";
    load_seconds: number;
    quality: QualityLevel;
    /** Set by the game, not a choice made in 3D. */
    time_of_day: TimeOfDay;
  };
  broadcast_failed: { reason: FailureReason };
  /** How smoothly it ran since the previous report, measured only while it could be seen. */
  broadcast_performance: {
    quality: QualityLevel;
    /** Time the picture was on screen and running, the pop-out window included. */
    watch_seconds: number;
    /** This and the next two are missing while the pop-out window is open. */
    fps?: number;
    /** Share of frames that took longer than 1/25 second. */
    slow_percent?: number;
    /** Times the picture stood still for 0.2 seconds or more. */
    freezes?: number;
    /** Pixels drawn per page pixel, times 100. Automatic quality lowers it on slow devices. */
    sharpness: number;
  };
  /** The game stopped although nobody paused it and no decision was waiting. */
  broadcast_stuck: { waiting_for: "game" | "picture"; stage: "between_innings" | "mid_inning" };
  broadcast_choice: { setting: keyof ViewerChoices; choice: ViewerChoices[keyof ViewerChoices] };
  /** The viewer skipped a play or asked to see it again. */
  broadcast_moment: { moment: "skip" | "replay"; play: PlayName };
  broadcast_download: { item: "voices" | "offline_3d"; step: DownloadStep };
  /** This device's announcer voices were given up in this game: too slow, or an error. */
  broadcast_voices_failed: { reason: "slow" | "broken" };
  /** A game was watched to its end in 3D. */
  broadcast_game_finished: Pick<ViewerChoices, "pace" | "manager">;
  /** 3D was left, or given up on while loading. Not sent when the browser closes the page first. */
  broadcast_closed: { visit_seconds: number; finished: "yes" | "no" };
};

type PitchEvent = Extract<PlayEvent, { kind: "pitch" }>;
export type PlayName =
  | Exclude<PlayEvent["kind"], "pitch">
  | NonNullable<PitchEvent["result"]>
  | PitchEvent["outcome"];

export const playName = (event: PlayEvent): PlayName =>
  event.kind === "pitch" ? (event.result ?? event.outcome) : event.kind;

/** Reports something that happened. Safe anywhere, the drawing loop included. */
export const track = <Name extends keyof BroadcastEvents>(
  name: Name,
  ...[params]: keyof BroadcastEvents[Name] extends never ? [] : [BroadcastEvents[Name]]
): void => sendEvent(name, params);

/** The step a download just took, if it is worth reporting. */
export const downloadStep = (before: string, after: string): DownloadStep | null => {
  const busy = (status: string) => status === "saving" || status === "downloading";
  if (!busy(before)) {
    if (busy(after)) return "started";
    // The very first request can fail, before there is anything to call a download.
    return after === "failed" && before !== "failed" ? "failed" : null;
  }
  if (busy(after)) return null;
  if (after === "failed") return "failed";
  return after === "saved" || after === "ready" ? "finished" : "stopped";
};
