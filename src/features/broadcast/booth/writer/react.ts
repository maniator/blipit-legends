import type { BoothLine } from "@feat/broadcast/booth/types";

import type { Moment } from "./banter/parse";
import type { Booth } from "./context";
import { PRIORITY } from "./context";
import type { Tokens } from "./tokens";

/** Share of remarks that become a conversation when the two of them have one to offer. */
const TALK_IT_OVER = 0.55;

export const react = (booth: Booth, when: Moment, tokens: Tokens = {}, spent = 0): BoothLine[] =>
  booth.deck.roll("react") < TALK_IT_OVER
    ? booth.banter.choose({
        slot: "pitch",
        moments: [when],
        seconds: booth.available - spent,
        priority: PRIORITY.insight,
        tokens,
      })
    : [];

/** General remarks wear out fast: one airing per game. */
export const once = (booth: Booth, text: string | null): string | null => {
  if (!text || booth.deck.hasTold(text)) return null;
  booth.deck.tell(text);
  return text;
};
