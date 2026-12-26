import * as React from "react";

import { resolveCustomIdsInString } from "@feat/customTeams/adapters/customTeamAdapter";
import { engineGamesAsSaves } from "@feat/engineGames/storage/engineSaves";
import type { EngineGameRecord } from "@feat/engineGames/storage/types";
import { ActionBtn } from "@feat/saves/components/SaveSlotList/styles";
import { MAX_SAVES, savesToDelete, saveToReplace } from "@feat/saves/storage/saveLimit";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";
import { appLog } from "@shared/utils/logger";
import { combineLatest } from "rxjs";

import { getDb } from "@storage/db";
import { formatSaveDate } from "@storage/saveIO";
import type { SaveRecord } from "@storage/types";

import { Notice } from "./styles";

interface Props {
  onOpenSaves: () => void;
}

/**
 * Warns, before a new game starts, that its automatic save will delete the oldest one.
 * Renders nothing while there is room for another save.
 */
const SaveLimitNotice: React.FunctionComponent<Props> = ({ onOpenSaves }) => {
  const [saves, setSaves] = React.useState<SaveRecord[]>([]);
  const { teams } = useCustomTeams();

  React.useEffect(() => {
    // Live, because a game just left may still be writing its save when this mounts.
    let cancelled = false;
    let subscription: { unsubscribe: () => void } | undefined;
    getDb()
      .then((db) => {
        if (cancelled) return;
        subscription = combineLatest([db.saves.find().$, db.engineGames.find().$]).subscribe(
          ([classic, engineGames]) =>
            setSaves([
              ...classic.map((d) => d.toJSON() as unknown as SaveRecord),
              ...engineGamesAsSaves(
                engineGames.map((d) => d.toJSON() as unknown as EngineGameRecord),
              ),
            ]),
        );
      })
      .catch((err: unknown) => appLog.warn("[SaveLimitNotice] could not read saves:", err));
    return () => {
      cancelled = true;
      subscription?.unsubscribe();
    };
  }, []);

  const oldest = saveToReplace(saves);
  if (!oldest) return null;
  const toDelete = savesToDelete(saves);

  const openSaves = (
    <ActionBtn type="button" onClick={onOpenSaves} data-testid="save-limit-open-saves">
      Open saves
    </ActionBtn>
  );

  return (
    <div data-testid="save-limit-notice">
      <Notice variant="warn" title="This game will replace your oldest save" action={openSaves}>
        Only {MAX_SAVES} saves are kept. Starting this game deletes{" "}
        <strong>{resolveCustomIdsInString(oldest.name, teams)}</strong>, last played{" "}
        {formatSaveDate(oldest.updatedAt)}. To keep it, delete{" "}
        {toDelete === 1 ? "a different save" : `${toDelete} other saves`} first.
      </Notice>
    </div>
  );
};

export default SaveLimitNotice;
