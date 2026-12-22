import * as React from "react";

import { PlayerLink } from "@feat/careerStats/styles";
import { useNavigate } from "react-router";

type Props = { name: string; path: string };

/** A player's name that opens their stats. */
const PlayerName: React.FunctionComponent<Props> = ({ name, path }) => {
  const navigate = useNavigate();
  return (
    <PlayerLink type="button" onClick={() => navigate(path)}>
      {name}
    </PlayerLink>
  );
};

export default PlayerName;
