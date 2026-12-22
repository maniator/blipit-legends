import type { Unsaved } from "@storage/deviceSpace";

const TEXT: Record<Unsaved, string> = {
  erased:
    "The device ran out of space, and your browser erased the teams, saves, seasons and stats on it to make room. BlipIt can\u2019t bring them back.",
  open: "Your teams, saves, seasons and stats can\u2019t be opened until there is some.",
  game: "Your last game, or a change to your saves, wasn\u2019t saved.",
  team: "Some teams, or changes to them, weren\u2019t saved.",
  season: "Some changes or results in your season weren\u2019t saved.",
  stats: "The stats of your last game weren\u2019t saved.",
};

/** The first, bold words of a notice. */
export const unsavedTitle = (unsaved: readonly Unsaved[]): string =>
  unsaved.includes("erased") ? "Your saved data was erased" : "This device is out of space";

export const unsavedText = (unsaved: readonly Unsaved[]): string =>
  // The rest follows from these two.
  unsaved.includes("erased")
    ? TEXT.erased
    : unsaved.includes("open")
      ? TEXT.open
      : unsaved.map((kind) => TEXT[kind]).join(" ");
