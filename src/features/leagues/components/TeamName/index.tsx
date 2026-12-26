import * as React from "react";

import type { SeasonTeamNames } from "@feat/leagues/utils/seasonTeamNames";

import { FullTeamName, ShortTeamName } from "./styles";

/** A team's full name where there is room for it, three letters on an upright phone. */
const TeamName: React.FunctionComponent<{ names: SeasonTeamNames }> = ({ names }) => (
  <>
    <ShortTeamName>{names.short}</ShortTeamName>
    <FullTeamName>{names.full}</FullTeamName>
  </>
);

export default TeamName;
