import * as React from "react";

import { useGameContext } from "@feat/gameplay/context/index";
import { playLinesOf } from "@feat/gameplay/context/playLines";

import { SrOnly } from "../LineScore/styles";

/** More new lines than this at once are an older save being opened, which may have no id. */
const MOST_AT_ONCE = 5;

/** Reads each play out to screen readers once it has been shown, with the score when it changed. */
const PlayAnnouncer: React.FunctionComponent = () => {
  const { plays, playLog, gameInstanceId, teamLabels, score } = useGameContext();
  const lines = playLinesOf({ plays, playLog });
  const count = lines.length;
  // The lines from `from` up to `to` are the news. What was there at the start is none.
  const [news, setNews] = React.useState({ game: gameInstanceId, from: count, to: count });
  const isOpened =
    news.game !== gameInstanceId || count < news.to || count > news.to + MOST_AT_ONCE;
  if (isOpened) setNews({ game: gameInstanceId, from: count, to: count });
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
