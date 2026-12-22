import type { MoreChoice } from "./props";
import type { BroadcastSettings, Watching } from "./settings";
import { chooseWatching, WATCH_OPTIONS } from "./settings";

const NOTES: Record<Watching, string> = {
  tv: "The broadcast cameras and announcers",
  radio: "Only the sound, easy on battery and data",
  seat: "Your own view, with the sounds of the park",
};

interface Options {
  settings: BroadcastSettings;
  onChange: (patch: Partial<BroadcastSettings>) => void;
  /** Why only radio works here. Null when all three do. */
  pictureProblem: string | null;
  /** Someone has just sat down, and will want to pick where. */
  onSeated: () => void;
}

/** How to follow the game: on television, on the radio, or from a seat in the ballpark. */
export const watchRow = (options: Options): MoreChoice => {
  const { settings, onChange, pictureProblem, onSeated } = options;
  return {
    kind: "choice",
    id: "watch",
    icon: "watch",
    label: "Watch from",
    note: pictureProblem ?? NOTES[settings.watching],
    value: settings.watching,
    options: WATCH_OPTIONS.filter(({ value }) => value === "radio" || pictureProblem === null),
    onChange: (value) => {
      onChange(chooseWatching(settings, value as Watching));
      if (value === "seat") onSeated();
    },
  };
};
