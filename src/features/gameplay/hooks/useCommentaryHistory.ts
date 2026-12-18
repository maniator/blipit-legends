import * as React from "react";

import { GameHistoryStore } from "@feat/careerStats/storage/gameHistoryStore";
import {
  type CommentaryHistory,
  type PriorBatting,
  type PriorPitching,
  priorPitching,
} from "@feat/gameplay/broadcast/commentary/history";
import { useGameContext } from "@feat/gameplay/context/index";

function gameHistory(gameId: string, key: string) {
  return {
    key,
    data: {
      gameId,
      batting: new Map<string, PriorBatting>(),
      pitching: new Map<string, PriorPitching>(),
    },
    batters: new Set<string>(),
    pitchers: new Set<string>(),
  };
}
type Session = ReturnType<typeof gameHistory>;

async function loadBatters(session: Session, ids: string[]) {
  if (!ids.length) return;
  for (const id of ids) session.batters.add(id);
  try {
    const result = await GameHistoryStore.getCareerStats(ids, {
      excludeGameId: session.data.gameId,
    });
    for (const id of ids) {
      const record = result[id];
      if (record?.gamesPlayed > 0) session.data.batting.set(id, record);
    }
  } catch {
    // An unavailable career store must never delay this game's broadcast.
  }
}

/** Read the bullpen serially. A reliever can enter without advance notice,
 * so collect prior appearances while the starter is still on the mound. */
async function loadPitchers(session: Session, ids: string[], cancelled: () => boolean) {
  for (const id of ids) {
    if (cancelled()) return;
    if (session.pitchers.has(id)) continue;
    session.pitchers.add(id);
    try {
      const rows = await GameHistoryStore.getPlayerCareerPitching(id);
      const record = priorPitching(rows, id, session.data.gameId);
      if (record) session.data.pitching.set(id, record);
    } catch {
      // Other pitchers can still have usable career records.
    }
  }
}

/** Read synchronously only when planning a new play. A late result updates
 * the session in place, never rerendering or replaying an on-air exchange. */
export function useCommentaryHistory(enabled: boolean) {
  const { gameInstanceId, gameOver, teams, lineupOrder, rosterBench, rosterPitchers } =
    useGameContext();
  const session = React.useRef<Session | undefined>(undefined);
  const key = JSON.stringify([gameInstanceId, ...teams]);
  React.useEffect(() => {
    if (!gameInstanceId || gameOver) {
      session.current = undefined;
      return;
    }
    if (session.current?.key !== key) session.current = gameHistory(gameInstanceId, key);
    if (!enabled) return;
    const current = session.current;
    let cancelled = false;
    // Avoid issuing duplicate reads during StrictMode's setup/cleanup cycle.
    queueMicrotask(() => {
      if (cancelled) return;
      const roster = (side: 0 | 1) =>
        new Set([...lineupOrder[side], ...rosterBench[side], ...rosterPitchers[side]]);
      const away = roster(0),
        home = roster(1);
      const unique = (ids: string[]) =>
        Array.from(new Set(ids)).filter((id) => id && !(away.has(id) && home.has(id)));
      const batters = unique([...lineupOrder.flat(), ...rosterBench.flat()]).filter(
        (id) => !current.batters.has(id),
      );
      void loadBatters(current, batters);
      void loadPitchers(current, unique(rosterPitchers.flat()), () => cancelled);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled, gameInstanceId, gameOver, key, lineupOrder, rosterBench, rosterPitchers]);
  return React.useCallback((): CommentaryHistory | undefined => session.current?.data, []);
}
