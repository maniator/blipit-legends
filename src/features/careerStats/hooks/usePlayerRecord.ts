import * as React from "react";

import {
  type CareerGames,
  loadCareerGames,
  type StatLines,
} from "@feat/careerStats/storage/careerGames";
import { withDecisions } from "@feat/careerStats/storage/decisions";
import { GameHistoryStore } from "@feat/careerStats/storage/gameHistoryStore";
import { type CareerParts, careerParts } from "@feat/careerStats/utils/gameChoices";
import { appLog } from "@shared/utils/logger";

export interface PlayerRecord extends StatLines, Pick<CareerGames, "seasonTeams"> {
  parts: CareerParts;
  /** How many games the player's team played in each season, by season id. */
  teamGameCounts: ReadonlyMap<string, number>;
}

const NOTHING: PlayerRecord = {
  batting: [],
  pitching: [],
  seasonTeams: [],
  parts: careerParts([], [], []),
  teamGameCounts: new Map(),
};

/**
 * Everything a player did in games that count, and what each of those games was for. Lines of a
 * game without a result are left out, such as a league game that is still being played.
 */
async function loadPlayerRecord(playerId: string): Promise<PlayerRecord> {
  const [batting, pitching] = await Promise.all([
    GameHistoryStore.getPlayerCareerBatting(playerId),
    GameHistoryStore.getPlayerCareerPitching(playerId),
  ]);
  const teamOfGame = new Map(
    [...batting, ...pitching].map(({ gameId, teamId }) => [gameId, teamId]),
  );
  const { seasons, seasonTeams, gamesOf } = await loadCareerGames([
    ...new Set(teamOfGame.values()),
  ]);
  // Only the games the player was in, each on the side the player was on.
  const own = [...gamesOf]
    .flatMap(([teamId, all]) => all.filter(({ id }) => teamOfGame.get(id) === teamId))
    .sort((a, b) => a.playedAt - b.playedAt);
  const games = await withDecisions(own, new Set(pitching.map(({ gameId }) => gameId)));
  const teamGameCounts = new Map<string, number>();
  for (const { kind, seasonId } of [...gamesOf.values()].flat()) {
    if (kind !== "season" || !seasonId) continue;
    teamGameCounts.set(seasonId, (teamGameCounts.get(seasonId) ?? 0) + 1);
  }
  const order = new Map(games.map(({ id }, i) => [id, i]));
  const counted = <Line extends { gameId: string }>(lines: Line[]) =>
    lines
      .filter(({ gameId }) => order.has(gameId))
      .sort((a, b) => order.get(a.gameId)! - order.get(b.gameId)!);
  return {
    batting: counted(batting),
    pitching: counted(pitching),
    seasonTeams,
    parts: careerParts(games, seasons, seasonTeams),
    teamGameCounts,
  };
}

export function usePlayerRecord(playerId: string | undefined): {
  loading: boolean;
  record: PlayerRecord;
} {
  const [answer, setAnswer] = React.useState<{ playerId: string; record: PlayerRecord } | null>(
    null,
  );
  React.useEffect(() => {
    if (!playerId) return;
    let cancelled = false;
    loadPlayerRecord(playerId)
      .catch((err) => {
        appLog.error("[usePlayerRecord] Failed to load the stats of player:", playerId, err);
        return NOTHING;
      })
      .then((record) => {
        if (!cancelled) setAnswer({ playerId, record });
      });
    return () => {
      cancelled = true;
    };
  }, [playerId]);
  const isCurrent = answer?.playerId === playerId;
  return {
    loading: Boolean(playerId) && !isCurrent,
    record: isCurrent && answer ? answer.record : NOTHING,
  };
}
