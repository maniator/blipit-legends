import * as React from "react";

import { useGameContext } from "@feat/gameplay/context/index";
import { type PlayLine, playLinesOf } from "@feat/gameplay/context/playLines";
import { currentSeedStr } from "@shared/utils/saves";
import { useLocalStorage } from "usehooks-ts";

import { SrOnly } from "../LineScore/styles";
import { Area, EmptyState, GameSeed, HeadingRow, Line, Log, Runs, Tag, Toggle } from "./styles";

/** Pixels from the top edge within which auto-scroll to newest entry fires. */
const SCROLL_THRESHOLD = 60;

const HALVES = [
  { arrow: "▲", name: "Top" },
  { arrow: "▼", name: "Bottom" },
] as const;

const Play: React.FunctionComponent<{ line: PlayLine }> = ({
  line: { tag, inning, half, text, runs },
}) => (
  <Line>
    <Tag $big={tag === "HR"} aria-hidden="true">
      {tag}
    </Tag>
    <span>
      <span aria-hidden="true">
        {HALVES[half].arrow}
        {inning}{" "}
      </span>
      <SrOnly>{`${HALVES[half].name} of inning ${inning}: `}</SrOnly>
      {text}
    </span>
    {runs > 0 && (
      <Runs>
        +{runs} {runs === 1 ? "run" : "runs"}
      </Runs>
    )}
  </Line>
);

/** Every pitch and call, in the announcer's words. Known only since the page was opened. */
const EveryPitch: React.FunctionComponent = () => {
  const { log, teams, teamLabels } = useGameContext();

  /** Replaces raw team IDs in old log entries with their display names. */
  const resolveEntry = (entry: string): string =>
    teams.reduce((s, id, i) => {
      const label = teamLabels[i];
      return id !== label ? s.replaceAll(id, label) : s;
    }, entry);

  if (log.length === 0)
    return (
      <EmptyState>
        No pitches since the game was opened. “Show plays only” has what came before.
      </EmptyState>
    );
  return log.map((announcement, idx) => (
    <Log key={idx} data-log-index={log.length - 1 - idx}>
      {resolveEntry(announcement)}
    </Log>
  ));
};

/** What happened in the game, newest first: a line for each play, or every pitch. */
const PlayByPlay: React.FunctionComponent = () => {
  const state = useGameContext();
  const lines = playLinesOf(state);
  // Remembered, because going from Classic to 3D or back builds this anew.
  const [everyPitch, setEveryPitch] = useLocalStorage("playByPlayEveryPitch", false);
  const areaRef = React.useRef<HTMLDivElement>(null);
  const count = everyPitch ? state.log.length : lines.length;

  React.useEffect(() => {
    const el = areaRef.current;
    // Newest first, so stay at the top, unless the reader has scrolled away from it.
    if (el && el.scrollTop < SCROLL_THRESHOLD) el.scrollTop = 0;
  }, [count]);

  return (
    <section aria-label="Play-by-play">
      <HeadingRow>
        <span>Play-by-play</span>
        <Toggle type="button" onClick={() => setEveryPitch(!everyPitch)}>
          {everyPitch ? "Show plays only" : "Show every pitch"}
        </Toggle>
      </HeadingRow>
      {everyPitch ? (
        <Area
          key="pitches"
          ref={areaRef}
          aria-live="polite"
          aria-atomic="false"
          data-testid="play-by-play-log"
        >
          <EveryPitch />
        </Area>
      ) : (
        // Not live: PlayAnnouncer reads each play out, also while this list is folded away.
        <Area key="plays" ref={areaRef} data-testid="play-lines">
          {lines.length === 0 ? (
            <EmptyState>No plays yet.</EmptyState>
          ) : (
            lines.map((line, i) => <Play key={i} line={line} />).reverse()
          )}
        </Area>
      )}
      <GameSeed data-testid="game-seed">Game seed: {currentSeedStr()}</GameSeed>
    </section>
  );
};

export default PlayByPlay;
