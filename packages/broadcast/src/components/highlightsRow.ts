import type { MoreAction } from "./props";

interface Options {
  /** The result is known and its play is over. */
  gameOver: boolean;
  /** Radio has no plays to look at. */
  onRadio: boolean;
  /** The game was opened from a save partway, so earlier plays are missing. */
  partial: boolean;
  /** Null while there is nothing to watch. */
  onWatch: (() => void) | null;
}

const noteFor = ({ gameOver, onRadio, partial, onWatch }: Options): string => {
  if (onWatch)
    return partial ? "The best plays since you came back" : "The best plays of this game";
  if (onRadio) return "Not on the radio";
  return gameOver ? "No plays to show from this game" : "Ready when the game is over";
};

/** The game's best plays, for whoever closed the final card or wants to see them again. */
export const highlightsRow = (options: Options): MoreAction => ({
  kind: "action",
  id: "highlights",
  icon: "star",
  label: "Highlights",
  note: noteFor(options),
  onPress: options.onWatch,
});
