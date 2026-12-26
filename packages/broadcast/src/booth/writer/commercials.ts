import type { Sponsor } from "@blipit/scene3d/timeline/commercials";
import { commercialBefore } from "@blipit/scene3d/timeline/commercials";
import type { State } from "@feat/gameplay/context/index";

import type { BoothLine } from "../types";
import type { Booth } from "./context";
import { COMMERCIALS } from "./phrases/commercials";
import { readSpot, spotLines } from "./spots";

/** The commercial in the break before the half that `state` is in. */
export const sponsorOf = (state: State): Sponsor | null =>
  commercialBefore(
    state.gameInstanceId ?? state.teamLabels.join("|"),
    state.inning,
    state.atBat as 0 | 1,
  );

/** Who says what in it. */
export const commercialLines = (sponsor: Sponsor) => spotLines(COMMERCIALS[sponsor]);

export const commercial = (booth: Booth, state: State): BoothLine[] => {
  const sponsor = sponsorOf(state);
  return sponsor ? readSpot(booth, COMMERCIALS[sponsor]) : [];
};
