import * as React from "react";

import { GameHistoryStore } from "@feat/careerStats/storage/gameHistoryStore";
import type { State } from "@feat/gameplay/context/index";
import { appLog } from "@shared/utils/logger";

import type { CareerBook } from "./careerBook";
import { careerBatting, careerPitching, NO_CAREERS } from "./careerBook";

const present = (entries: (readonly [string, string | null])[]): Record<string, string> =>
  Object.fromEntries(entries.filter((entry): entry is [string, string] => entry[1] !== null));

const load = async (
  batterIds: string[],
  { pitcherIds, gameId }: { pitcherIds: string[]; gameId?: string },
): Promise<CareerBook> => {
  const [batting, pitching] = await Promise.all([
    GameHistoryStore.getCareerStats(batterIds, { excludeGameId: gameId }),
    Promise.all(pitcherIds.map((id) => GameHistoryStore.getPlayerCareerPitching(id))),
  ]);
  return {
    batters: present(Object.entries(batting).map(([id, totals]) => [id, careerBatting(totals)])),
    pitchers: present(
      pitcherIds.map((id, i) => [
        id,
        careerPitching(pitching[i].filter((game) => game.gameId !== gameId)),
      ]),
    ),
  };
};

const listOf = (...ids: string[][]): string => [...new Set(ids.flat())].sort().join("\n");

/** Career numbers from earlier games for everyone on both rosters, read once per game. */
export const useCareerBook = (state: State): CareerBook => {
  const { lineupOrder, rosterBench, rosterPitchers } = state;
  const gameId = state.countsAs ?? state.gameInstanceId;
  // Everybody who has played or still may, so a substitution changes nothing here. Pitchers who
  // have left are listed with the hitters who have, and are not hitters.
  const hitters = [...lineupOrder, ...rosterBench, ...state.substitutedOut].map((ids) =>
    ids.filter((id) => !rosterPitchers.some((staff) => staff.includes(id))),
  );
  const batters = listOf(...hitters);
  const pitchers = listOf(...rosterPitchers);
  const key = `${gameId}\n${batters}\n${pitchers}`;
  const [loaded, setLoaded] = React.useState({ key: "", book: NO_CAREERS });

  React.useEffect(() => {
    let wanted = true;
    load(batters.split("\n").filter(Boolean), {
      pitcherIds: pitchers.split("\n").filter(Boolean),
      gameId,
    })
      .then((book) => wanted && setLoaded({ key, book }))
      .catch((error) => appLog.warn("broadcast: no career numbers", error));
    return () => {
      wanted = false;
    };
  }, [key, batters, pitchers, gameId]);

  return loaded.key === key ? loaded.book : NO_CAREERS;
};
