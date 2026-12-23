import * as React from "react";

import { useGameContext } from "@feat/gameplay/context/index";
import { playLinesOf } from "@feat/gameplay/context/playLines";

import { SrOnly } from "../LineScore/styles";

/** Reads each play out to screen readers once it has been shown, with the score when it changed. */
const PlayAnnouncer: React.FunctionComponent = () => {
  const state = useGameContext();
  const lines = playLinesOf(state);
  // What was there when the page or the game was opened is no news.
  const [opened, setOpened] = React.useState({ game: state.gameInstanceId, lines: lines.length });
  if (opened.game !== state.gameInstanceId)
    setOpened({ game: state.gameInstanceId, lines: lines.length });

  const line = lines.length > opened.lines ? lines[lines.length - 1] : undefined;
  const score = state.teamLabels.map((name, team) => `${name} ${state.score[team]}`).join(", ");
  const words = line && `${line.text}.${line.runs > 0 ? ` ${score}.` : ""}`;
  return (
    <SrOnly role="status" data-testid="play-announcer">
      {/* A new element each time, so that the same words twice in a row are read twice. */}
      {words && <span key={lines.length}>{words}</span>}
    </SrOnly>
  );
};

export default PlayAnnouncer;
