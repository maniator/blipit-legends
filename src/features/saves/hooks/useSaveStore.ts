import * as React from "react";

import { engineGamesAsSaves } from "@feat/engineGames/storage/engineSaves";
import type { EngineGameRecord } from "@feat/engineGames/storage/types";
import { lastPlayedFirst } from "@feat/saves/storage/saveLimit";
import { SaveStore } from "@feat/saves/storage/saveStore";
import { useLiveRxQuery } from "rxdb/plugins/react";

import type { SaveRecord } from "@storage/types";

export interface SaveStoreHook {
  /** Reactively-updated list of all saves, sorted by most recently updated. */
  saves: SaveRecord[];
  deleteSave: (saveId: string) => Promise<void>;
  exportRxdbSave: (saveId: string) => Promise<string>;
  importRxdbSave: (json: string) => Promise<SaveRecord>;
}

const SAVES_QUERY = { selector: {}, sort: [{ updatedAt: "desc" as const }] };
const ENGINE_GAMES_QUERY = { selector: { seasonGameId: "" } };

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
  const isLoading = classic.loading || onNew.loading;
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

  const deleteSave = React.useCallback((saveId: string) => SaveStore.deleteSave(saveId), []);

  const exportRxdbSave = React.useCallback(
    (saveId: string) => SaveStore.exportRxdbSave(saveId),
    [],
  );

  const importRxdbSave = React.useCallback((json: string) => SaveStore.importRxdbSave(json), []);

  return {
    saves,
    deleteSave,
    exportRxdbSave,
    importRxdbSave,
  };
};
