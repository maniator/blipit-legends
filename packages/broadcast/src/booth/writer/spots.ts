import type { Announcer, BoothLine } from "../types";
import type { Booth } from "./context";
import { color, pbp, PRIORITY, reply } from "./context";
import { secondsFor } from "./words";

/** A commercial or a promo: Walt reads, Jim asks, Walt answers. */
export type Spot = readonly [read: string, asks: string, answer: string];

/** Who says what in it. */
export const spotLines = ([read, asks, answer]: Spot): { speaker: Announcer; text: string }[] => [
  { speaker: "play_by_play", text: read },
  { speaker: "color", text: asks },
  { speaker: "play_by_play", text: answer },
];

/** For the pauses between the two of them, and a slow reader. */
const SPARE_SECONDS = 1;

/** Nothing, unless there is time for all of it: the joke is in the last line. */
export const readSpot = (booth: Booth, spot: Spot): BoothLine[] => {
  const lines = spotLines(spot);
  const isSayable = lines.every(({ speaker, text }) => booth.deck.offers([text], speaker));
  if (!isSayable || secondsFor(lines) + SPARE_SECONDS > booth.available) return [];
  const [read, asks, answer] = spot;
  return [
    ...pbp(read, "engaged", PRIORITY.score),
    ...reply(color(asks, "engaged", PRIORITY.score)),
    ...reply(pbp(answer, "calm", PRIORITY.score)),
  ];
};
