import { promoBefore } from "@blipit/scene3d/timeline/commercials";
import type { State } from "@feat/gameplay/context/index";

import type { BoothLine, CommentaryStyle } from "../types";
import type { Booth } from "./context";
import { RADIO_SHOWS, TV_SHOWS, type TvShow } from "./phrases/promos";
import { readSpot, type Spot } from "./spots";

/** The promo in the break before the half that `state` is in, for a show on the same kind of station. */
export const promoOf = (state: State, style: CommentaryStyle): Spot | null => {
  const shows: readonly { lines: Spot }[] = style === "television" ? TV_SHOWS : RADIO_SHOWS;
  const game = state.gameInstanceId ?? state.teamLabels.join("|");
  return promoBefore(shows, game, state.inning, state.atBat as 0 | 1)?.lines ?? null;
};

export const promo = (booth: Booth, state: State): BoothLine[] => {
  const spot = promoOf(state, booth.style);
  return spot ? readSpot(booth, spot) : [];
};

/** The TV show whose promo has this line in it. */
export const showPromotedBy = (text: string): TvShow | null =>
  TV_SHOWS.find(({ lines }) => lines.includes(text)) ?? null;
