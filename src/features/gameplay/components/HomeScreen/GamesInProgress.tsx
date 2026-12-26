import * as React from "react";

import type { HomeLeagues } from "@feat/leagues/utils/homeLeagues";
import { isLeagueSave } from "@feat/leagues/utils/leagueSave";
import Icon from "@shared/components/Icon";
import { appLog } from "@shared/utils/logger";

import type { SaveRecord } from "@storage/types";

import { InProgress, Resume } from "./styles";

export type ResumeProps = {
  onResumeCurrent?: () => void;
  onResumeLeagueGame?: (id: string) => void;
  onLoadSave?: (save: SaveRecord) => void;
};

/** A league can have more than one paused game. Open each by its own address, with no
 * new play/watch choice, so LeagueGamePage restores the exact decision and manager. */
export default function GamesInProgress({
  leagues,
  onResumeCurrent,
  onResumeLeagueGame,
  onLoadSave,
}: ResumeProps & { leagues?: HomeLeagues }) {
  const games = leagues?.games ?? [];
  const currentLeague = games.some((game) => game.current);
  const [saved, setSaved] = React.useState<SaveRecord>();
  // If Resume already points at a league game, the last unfinished exhibition
  // can still be reached without hunting through the full list of saves.
  React.useEffect(() => {
    if (!currentLeague || !onLoadSave) return;
    let cancelled = false;
    import("@feat/saves/storage/saveStore")
      .then(({ SaveStore }) => SaveStore.listSaves())
      .then((saves) => {
        if (!cancelled)
          setSaved(
            saves.find(
              (s) => s.stateSnapshot && !s.stateSnapshot.state.gameOver && !isLeagueSave(s),
            ),
          );
      })
      .catch((err: unknown) => appLog.warn("[home] could not check for an exhibition:", err));
    return () => {
      cancelled = true;
    };
  }, [currentLeague, onLoadSave]);

  if (!onResumeCurrent && !games.length) return null;
  return (
    <InProgress aria-label="Games in progress">
      <h2>Games in progress</h2>
      <div>
        {games.map((game) => {
          const current = game.current && onResumeCurrent;
          return (
            <Resume
              key={game.id}
              data-testid={current ? "home-resume-current-game-button" : "home-resume-league-game"}
              onClick={onResumeLeagueGame ? () => onResumeLeagueGame(game.id) : onResumeCurrent}
            >
              <Icon name="play" />
              <span>
                {game.league}
                <small>{game.matchup}</small>
                {game.line && <small>{game.line}</small>}
              </span>
              <strong>Resume</strong>
            </Resume>
          );
        })}
        {!currentLeague && onResumeCurrent && (
          <Resume onClick={onResumeCurrent} data-testid="home-resume-current-game-button">
            <Icon name="play" />
            <span>Resume Current Game{leagues?.exhibition && <small>Exhibition</small>}</span>
            <Icon name="open" size={18} />
          </Resume>
        )}
        {currentLeague && saved && onLoadSave && (
          <Resume onClick={() => onLoadSave(saved)} data-testid="home-resume-exhibition">
            <Icon name="play" />
            <span>
              Exhibition<small>{saved.name}</small>
            </span>
            <strong>Resume</strong>
          </Resume>
        )}
      </div>
    </InProgress>
  );
}
