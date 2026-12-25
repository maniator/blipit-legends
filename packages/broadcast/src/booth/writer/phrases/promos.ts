import type { Spot } from "../spots";

/** A made-up show on television, with what its card in the corner of the picture says. */
export interface TvShow {
  id: "infield_fly" | "dugout_kitchen" | "everybodys_safe";
  title: string;
  airs: string;
  lines: Spot;
}

/**
 * Promos for shows that do not exist: Walt reads, Jim asks, Walt answers. Each line is one
 * recording. On TV they are for TV shows, and on the radio for radio shows.
 */
export const TV_SHOWS: readonly TvShow[] = [
  {
    id: "infield_fly",
    title: "Infield Fly",
    airs: "Tuesdays 8 ET / 5 PT",
    lines: [
      "Tuesdays at eight Eastern, five Pacific: Infield Fly. He's a detective. He's also a shortstop.",
      "When does he sleep?",
      "Road games.",
    ],
  },
  {
    id: "dugout_kitchen",
    title: "Dugout Kitchen",
    airs: "Thursdays 8 ET / 5 PT",
    lines: [
      "Thursdays at eight Eastern, five Pacific: Dugout Kitchen.",
      "What are they making?",
      "Sunflower seeds.",
    ],
  },
  {
    id: "everybodys_safe",
    title: "Everybody's Safe",
    airs: "Sundays 8 ET / 5 PT",
    lines: [
      "Sundays at eight Eastern, five Pacific: Everybody's Safe. The show about an umpire who can't say no.",
      "Is it any good?",
      "He says it is.",
    ],
  },
];

export const RADIO_SHOWS: readonly { lines: Spot }[] = [
  {
    lines: ["Coming up next: An Hour of Rain Delay.", "Is it live?", "Depends on the weather."],
  },
  {
    lines: ["Coming up next: Birdwatching, on the radio.", "How does that work?", "Quietly."],
  },
  {
    lines: [
      "Tonight at eight Eastern, five Pacific: The Lost and Found Hour.",
      "What have they got?",
      "Your other glove.",
    ],
  },
];
