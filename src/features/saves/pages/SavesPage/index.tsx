import * as React from "react";

import { resolveCustomIdsInString } from "@feat/customTeams/adapters/customTeamAdapter";
import SaveSlotList from "@feat/saves/components/SaveSlotList";
import { useImportSave } from "@feat/saves/hooks/useImportSave";
import { useSaveSlotActions } from "@feat/saves/hooks/useSaveSlotActions";
import { SaveStore } from "@feat/saves/storage/saveStore";
import { TRANSFER_NOTE } from "@feat/saves/transferNote";
import { onSavesMoved } from "@feat/saves/utils/savesMoved";
import Icon from "@shared/components/Icon";
import { useNavigate, useOutletContext } from "react-router";

import { teamsCollection } from "@storage/db";
import type { AppShellOutletContext } from "@storage/types";
import type { SaveRecord, TeamRecord } from "@storage/types";

import {
  BackBtn,
  EmptyState,
  ErrorMessage,
  FileInput,
  ImportSection,
  LoadingState,
  PageContainer,
  PageHeader,
  PageTitle,
} from "./styles";

/**
 * Standalone Saves page.
 *
 * Loads saves directly from SaveStore (non-reactive) rather than via the
 * reactive RxDB hook so it can live outside the <RxDatabaseProvider> tree.
 * The "Load" action is routed through AppShell outlet context so AppShell
 * can store the pending save, mount the Game, and navigate to /game.
 */
const SavesPage: React.FunctionComponent = () => {
  const navigate = useNavigate();
  const { onLoadSave, onSaveDeleted, hasActiveSession, onResumeCurrent } =
    useOutletContext<AppShellOutletContext>();
  const [saves, setSaves] = React.useState<SaveRecord[]>([]);
  const [loading, setLoading] = React.useState(true);
  const [teams, setTeams] = React.useState<TeamRecord[]>([]);

  const { importError, importing, handleFileImport } = useImportSave({
    importFn: SaveStore.importRxdbSave.bind(SaveStore),
    onSuccess: onLoadSave,
  });

  const loadSaves = React.useCallback(() => {
    Promise.allSettled([SaveStore.listSaves(), teamsCollection().then((col) => col.find().exec())])
      .then(([saveResult, teamsResult]) => {
        setSaves(saveResult.status === "fulfilled" ? saveResult.value : []);
        setTeams(
          teamsResult.status === "fulfilled"
            ? teamsResult.value.map((d) => d.toJSON() as unknown as TeamRecord)
            : [],
        );
      })
      .finally(() => setLoading(false));
  }, []);

  React.useEffect(() => {
    loadSaves();
    return onSavesMoved(loadSaves);
  }, [loadSaves]);

  const { handleDelete } = useSaveSlotActions({
    deleteSave: (id) => SaveStore.deleteSave(id),
    exportSave: (id) => SaveStore.exportRxdbSave(id),
    onDeleted: (id) => {
      setSaves((prev) => prev.filter((s) => s.id !== id));
      onSaveDeleted();
    },
  });

  return (
    <PageContainer data-testid="saves-page">
      <PageHeader>
        <BackBtn
          type="button"
          onClick={() => navigate("/")}
          data-testid="saves-page-back-button"
          aria-label="Back to Home"
        >
          ← Back to Home
        </BackBtn>
        {hasActiveSession && (
          <BackBtn
            type="button"
            onClick={onResumeCurrent}
            data-testid="saves-page-back-to-game-button"
            aria-label="Back to Game"
          >
            ← Back to Game
          </BackBtn>
        )}
      </PageHeader>

      <PageTitle>
        <Icon name="saves" /> Saves
      </PageTitle>

      {loading ? (
        <LoadingState>Loading saves…</LoadingState>
      ) : saves.length === 0 ? (
        <EmptyState data-testid="saves-page-empty">No saves yet.</EmptyState>
      ) : (
        <SaveSlotList
          saves={saves}
          resolveName={(name) => resolveCustomIdsInString(name, teams)}
          onLoad={onLoadSave}
          onDelete={handleDelete}
        />
      )}

      <ImportSection>
        <EmptyState>{TRANSFER_NOTE}</EmptyState>
        <FileInput
          hidden
          type="file"
          aria-label="Import save from file"
          accept=".json,application/json"
          onChange={handleFileImport}
          disabled={importing}
          data-testid="import-save-file-input"
        />
      </ImportSection>

      {importError && <ErrorMessage data-testid="import-error">{importError}</ErrorMessage>}
    </PageContainer>
  );
};

export default SavesPage;
