import * as React from "react";

import { engineGamesAsSaves } from "@feat/engineGames/storage/engineSaves";
import type { EngineGameRecord } from "@feat/engineGames/storage/types";
import { lastPlayedFirst } from "@feat/saves/storage/saveLimit";
import { SaveStore } from "@feat/saves/storage/saveStore";
import { useLiveRxQuery } from "rxdb/plugins/react";

import type { GameEvent, GameSetup, ProgressSummary, SaveRecord } from "@storage/types";

export interface SaveStoreHook {
  /** Reactively-updated list of all saves, sorted by most recently updated. */
  saves: SaveRecord[];
  createSave: (setup: GameSetup, meta?: { name?: string; id?: string }) => Promise<string>;
  appendEvents: (saveId: string, events: GameEvent[]) => Promise<void>;
  updateProgress: (saveId: string, progressIdx: number, summary?: ProgressSummary) => Promise<void>;
  deleteSave: (saveId: string) => Promise<void>;
  exportRxdbSave: (saveId: string) => Promise<string>;
  importRxdbSave: (json: string) => Promise<SaveRecord>;
}

const SAVES_QUERY = { selector: {}, sort: [{ updatedAt: "desc" as const }] };
const ENGINE_GAMES_QUERY = { selector: { seasonGameId: "" } };

/** RxDB's `loading` is always false, but the results are another list from the first answer on. */
const useHasAnswered = ({ results, error }: { results: unknown; error: unknown }): boolean => {
  const [initial] = React.useState(results);
  return results !== initial || Boolean(error);
};

/**
 * React hook for accessing RxDB saves.
 *
 * Uses RxDB's built-in `useLiveRxQuery` (from `rxdb/plugins/react`) so the
 * returned `saves` list re-renders automatically whenever any save is created,
 * updated, or deleted — no manual refresh needed.
 *
 * Requires `<RxDatabaseProvider>` to be present in the component tree.
 * All write operations are stable `useCallback` wrappers around `SaveStore`.
 */
export const useSaveStore = (): SaveStoreHook => {
  const classic = useLiveRxQuery<SaveRecord>({ collection: "saves", query: SAVES_QUERY });
  const onNew = useLiveRxQuery<EngineGameRecord>({
    collection: "engineGames",
    query: ENGINE_GAMES_QUERY,
  });
  const { results } = classic;
  const { results: engineGames } = onNew;

  // Half a list would name the wrong save as the last one played.
  const hasClassic = useHasAnswered(classic);
  const hasNew = useHasAnswered(onNew);
  const isLoading = !hasClassic || !hasNew;
  const saves = React.useMemo(
    () =>
      isLoading
        ? []
        : lastPlayedFirst([
            // One that is moving to the new engine is in both for a moment.
            ...results
              .map((d) => d.toJSON() as unknown as SaveRecord)
              .filter(({ id }) => !engineGames.some((game) => game.primary === id)),
            ...engineGamesAsSaves(
              engineGames.map((d) => d.toJSON() as unknown as EngineGameRecord),
            ),
          ]),
    [results, engineGames, isLoading],
  );

  const createSave = React.useCallback(
    (setup: GameSetup, meta?: { name?: string; id?: string }) => SaveStore.createSave(setup, meta),
    [],
  );

  const appendEvents = React.useCallback(
    (saveId: string, events: GameEvent[]) => SaveStore.appendEvents(saveId, events),
    [],
  );

  const updateProgress = React.useCallback(
    (saveId: string, progressIdx: number, summary?: ProgressSummary) =>
      SaveStore.updateProgress(saveId, progressIdx, summary),
    [],
  );

  const deleteSave = React.useCallback((saveId: string) => SaveStore.deleteSave(saveId), []);

  const exportRxdbSave = React.useCallback(
    (saveId: string) => SaveStore.exportRxdbSave(saveId),
    [],
  );

  const importRxdbSave = React.useCallback((json: string) => SaveStore.importRxdbSave(json), []);

  return {
    saves,
    createSave,
    appendEvents,
    updateProgress,
    deleteSave,
    exportRxdbSave,
    importRxdbSave,
  };
};
