import type { Announcer } from "./types";

/** Invented for this game. Used in what they call each other and in captions. */
export const ANNOUNCERS: Record<Announcer, { first: string; full: string }> = {
  play_by_play: { first: "Walt", full: "Walt Brannigan" },
  color: { first: "Josie", full: "Josie Calder" },
};
