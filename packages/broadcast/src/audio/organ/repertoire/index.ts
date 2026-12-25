import type { OrganPiece } from "@blipit/scene3d/timeline/types";

import type { Tune } from "../score";
import { AT_BAT } from "./atBat";
import { PITCHING_CHANGE, POSTGAME, PREGAME, STRETCH, VICTORY } from "./ceremony";
import { HALF_INNING } from "./halfInning";
import { CHARGE, CLAP } from "./rally";
import { HOMERUN, RUN } from "./stingers";
import { STRIKEOUT } from "./strikeout";
import { TENSION } from "./tension";

export const REPERTOIRE: Record<OrganPiece, readonly Tune[]> = {
  at_bat: AT_BAT,
  charge: CHARGE,
  clap: CLAP,
  tension: TENSION,
  strikeout: STRIKEOUT,
  run: RUN,
  homerun: HOMERUN,
  half_inning: HALF_INNING,
  pregame: PREGAME,
  stretch: STRETCH,
  victory: VICTORY,
  postgame: POSTGAME,
  pitching_change: PITCHING_CHANGE,
};
