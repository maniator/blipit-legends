import * as React from "react";

import { useGameContext } from "@feat/gameplay/context/index";
import { playLinesOf } from "@feat/gameplay/context/playLines";

import { SrOnly } from "../LineScore/styles";

/** Reads each play out to screen readers once it has been shown, with the score when it changed. */
const PlayAnnouncer: React.FunctionComponent = () => {
  const { plays, playLog, gameInstanceId, teamLabels, score } = useGameContext();
  const lines = playLinesOf({ plays, playLog });
  const count = lines.length;
  // The lines from `from` up to `to` are the news. What was there at the start is none.
  const [news, setNews] = React.useState({ game: gameInstanceId, from: count, to: count });
  if (news.game !== gameInstanceId || count < news.to)
    setNews({ game: gameInstanceId, from: count, to: count });
  else if (count > news.to) setNews({ ...news, from: news.to, to: count });

  const told = lines.slice(news.from, news.to);
  const standing = teamLabels.map((name, team) => `${name} ${score[team]}`).join(", ");
  const words = [
    ...told.map((line) => line.text),
    ...(told.some((line) => line.runs > 0) ? [standing] : []),
  ].map((sentence) => `${sentence}.`);
  return (
    <SrOnly role="status" data-testid="play-announcer">
      {/* A new element each time, so that the same words twice in a row are read twice. */}
      {words.length > 0 && <span key={news.to}>{words.join(" ")}</span>}
    </SrOnly>
  );
};

export default PlayAnnouncer;
