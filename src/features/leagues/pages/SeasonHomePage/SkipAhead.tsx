import * as React from "react";

import type { PlayAheadProgress } from "@feat/league/storage/leagueStore";
import { playAhead } from "@feat/league/storage/leagueStore";
import { GameActionBtn } from "@feat/leagues/components/styles";
import { mayReplayLeftGames } from "@feat/leagues/utils/leftGames";
import Icon from "@shared/components/Icon";
import { appLog } from "@shared/utils/logger";

import {
  GameActionRow,
  SeasonProgress,
  SimulateError,
  SkipAheadMsg,
  SkipAheadSection,
} from "./styles";

const DAYS_IN_WEEK = 7;

const OWN_GAMES_QUESTION =
  "This also plays your team's games, without you managing them. They can't be played again. Continue?";

const countGames = (count: number): string => `${count} ${count === 1 ? "game" : "games"}`;

interface Props {
  seasonId: string;
  managesTeam: boolean;
  /** Game days left, today included. */
  daysLeft: number;
  /** Something else is being simulated. */
  disabled: boolean;
  /** Told when playing starts and ends. */
  onPlaying: (playing: boolean) => void;
}

/** Plays a week or the rest of the season in one go, and shows how far it is. */
const SkipAhead: React.FunctionComponent<Props> = ({
  seasonId,
  managesTeam,
  daysLeft,
  disabled,
  onPlaying,
}) => {
  const [progress, setProgress] = React.useState<PlayAheadProgress | null>(null);
  const [stopping, setStopping] = React.useState(false);
  const [message, setMessage] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const runRef = React.useRef<AbortController | null>(null);
  const stopRef = React.useRef<HTMLButtonElement>(null);
  const isPlaying = progress !== null;

  // Nobody could stop it from another page, so leaving this one does.
  React.useEffect(() => () => runRef.current?.abort(), []);

  // The button that had the focus is gone.
  React.useEffect(() => {
    if (isPlaying) stopRef.current?.focus();
  }, [isPlaying]);

  const play = async (days?: number) => {
    if (runRef.current) return;
    if (managesTeam && !window.confirm(OWN_GAMES_QUESTION)) return;
    // Before anything is awaited, so that a second click can't start another run.
    const run = new AbortController();
    runRef.current = run;
    onPlaying(true);
    setMessage(null);
    setError(null);
    try {
      // Every team's games are played, so no team is the player's here.
      if (!(await mayReplayLeftGames({ seasonId, userSeasonTeamId: null }))) return;
      const { gamesSimulated } = await playAhead({
        seasonId,
        days,
        signal: run.signal,
        onProgress: setProgress,
      });
      setMessage(
        `${run.signal.aborted ? "Stopped after" : "Played"} ${countGames(gamesSimulated)}.`,
      );
    } catch (err: unknown) {
      appLog.error("[SkipAhead] could not play on:", err);
      setError(err instanceof Error ? err.message : "Unable to simulate games. Please try again.");
    } finally {
      runRef.current = null;
      setProgress(null);
      setStopping(false);
      onPlaying(false);
    }
  };

  const stop = () => {
    runRef.current?.abort();
    setStopping(true);
  };

  if (progress) {
    const { played, total } = progress;
    return (
      <SkipAheadSection data-testid="skip-ahead-progress">
        <SkipAheadMsg>
          Played {played} of {countGames(total)}
        </SkipAheadMsg>
        <SeasonProgress
          value={played}
          max={total}
          aria-label={`Played ${played} of ${countGames(total)}`}
        />
        <GameActionRow>
          <GameActionBtn
            ref={stopRef}
            type="button"
            onClick={stop}
            disabled={stopping}
            data-testid="skip-ahead-stop-button"
          >
            {stopping ? "Stopping…" : "Stop"}
          </GameActionBtn>
        </GameActionRow>
      </SkipAheadSection>
    );
  }

  return (
    <SkipAheadSection>
      <GameActionRow>
        {daysLeft > DAYS_IN_WEEK && (
          <GameActionBtn
            type="button"
            onClick={() => void play(DAYS_IN_WEEK)}
            disabled={disabled}
            data-testid="play-week-button"
          >
            <Icon name="skip" /> Play a week
          </GameActionBtn>
        )}
        <GameActionBtn
          type="button"
          onClick={() => void play()}
          disabled={disabled}
          data-testid="play-to-end-button"
        >
          <Icon name="skip" /> Play to the end
        </GameActionBtn>
      </GameActionRow>
      {message !== null && <SkipAheadMsg role="status">{message}</SkipAheadMsg>}
      {error !== null && <SimulateError>{error}</SimulateError>}
    </SkipAheadSection>
  );
};

export default SkipAhead;
