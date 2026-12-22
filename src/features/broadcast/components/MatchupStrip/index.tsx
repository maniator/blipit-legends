import * as React from "react";

import { useGameContext } from "@feat/gameplay/context/index";

import {
  battingLine,
  battingStat,
  currentBatterId,
  currentPitcher,
  fieldingTeam,
  pitcherEntry,
  pitchingLine,
  playerName,
} from "../gameFacts";
import { Fact, Player, Role, Strip } from "./styles";

/** Who is batting and pitching, in the page below the picture where a phone has room. */
const MatchupStrip: React.FunctionComponent = () => {
  const state = useGameContext();
  if (state.gameOver) return null;
  const batterId = currentBatterId(state);
  const pitcher = currentPitcher(state);
  const defense = fieldingTeam(state);
  const hitting = battingLine(battingStat(state, state.atBat, batterId));
  const pitching = pitchingLine(pitcherEntry(state, defense, pitcher.id));
  const count = state.pitcherPitchCount[defense];
  return (
    <Strip data-testid="broadcast-matchup">
      <Player>
        <Role>At bat</Role>
        <strong>{playerName(state, state.atBat, batterId)}</strong>
        {hitting && <Fact>{hitting}</Fact>}
      </Player>
      <Player>
        <Role>Pitching</Role>
        <strong>{pitcher.name}</strong>
        <Fact>
          {[pitching, `${count} ${count === 1 ? "pitch" : "pitches"}`].filter(Boolean).join(", ")}
        </Fact>
      </Player>
    </Strip>
  );
};

export default MatchupStrip;
