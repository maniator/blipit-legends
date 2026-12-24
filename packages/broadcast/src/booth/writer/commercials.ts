import type { Sponsor } from "@blipit/scene3d/timeline/commercials";
import { commercialBefore } from "@blipit/scene3d/timeline/commercials";
import type { Announcer, BoothLine } from "@feat/broadcast/booth/types";
import type { State } from "@feat/gameplay/context/index";

import type { Booth } from "./context";
import { color, pbp, PRIORITY, reply } from "./context";
import { COMMERCIALS } from "./phrases/commercials";
import { secondsFor } from "./words";

/** The commercial in the break before the half that `state` is in. */
export const sponsorOf = (state: State): Sponsor | null =>
  commercialBefore(
    state.gameInstanceId ?? state.teamLabels.join("|"),
    state.inning,
    state.atBat as 0 | 1,
  );

/** Who says what in it. */
export const commercialLines = (sponsor: Sponsor): { speaker: Announcer; text: string }[] => {
  const [read, asks, answer] = COMMERCIALS[sponsor];
  return [
    { speaker: "play_by_play", text: read },
    { speaker: "color", text: asks },
    { speaker: "play_by_play", text: answer },
  ];
};

/** For the pauses between the two of them, and a slow reader. */
const SPARE_SECONDS = 1;

/** Nothing, unless there is time for all of it: the joke is in the last line. */
export const commercial = (booth: Booth, state: State): BoothLine[] => {
  const sponsor = sponsorOf(state);
  if (!sponsor) return [];
  const lines = commercialLines(sponsor);
  const isSayable = lines.every(({ speaker, text }) => booth.deck.offers([text], speaker));
  if (!isSayable || secondsFor(lines) + SPARE_SECONDS > booth.available) return [];
  const [read, asks, answer] = COMMERCIALS[sponsor];
  return [
    ...pbp(read, "engaged", PRIORITY.score),
    ...reply(color(asks, "engaged", PRIORITY.score)),
    ...reply(pbp(answer, "calm", PRIORITY.score)),
  ];
};
