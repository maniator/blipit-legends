import * as React from "react";

import type { Strategy } from "@feat/gameplay/context/index";
import type { ManagerDecisionValues } from "@feat/gameplay/context/managerDecisionValues";
import SaveSlotList from "@feat/saves/components/SaveSlotList";
import { TRANSFER_NOTE } from "@feat/saves/transferNote";
import Icon from "@shared/components/Icon";

import type { SaveRecord } from "@storage/types";

import {
  CloseButton,
  Dialog,
  DialogTitle,
  EmptyMsg,
  ErrorMsg,
  FileInput,
  SavesButton,
  SectionHeading,
  SmallButton,
  SuccessMsg,
} from "./styles";
import { useSavesModal } from "./useSavesModal";

interface Props {
  strategy: Strategy;
  /** Null while a league game is only watched. */
  managedTeam: 0 | 1 | null;
  managerMode: boolean;
  decisionValues?: ManagerDecisionValues;
  currentSaveId: string | null;
  onSaveIdChange: (id: string | null) => void;
  onLoadSave?: (slot: SaveRecord, onLoaded: () => void) => void;
  /** When true a real game session is active and "Save current game" is shown. */
  gameStarted?: boolean;
}

const SavesModal: React.FunctionComponent<Props> = (props) => {
  const {
    ref,
    saves,
    importError,
    importing,
    open,
    close,
    handleSave,
    saveError,
    isKeptLeagueGame,
    handleLoad,
    handleDelete,
    handleFileImport,
    resolveSaveName,
    handleImportHistoryFile,
    historyImportError,
    historyImportSuccess,
  } = useSavesModal(props);

  const handleClose = close;

  const handleClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (!ref.current?.open) return;
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return;
    const outside =
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom;
    if (outside) handleClose();
  };

  return (
    <>
      <SavesButton
        $variant="saves"
        onClick={open}
        aria-label="Open saves panel"
        data-testid="saves-button"
      >
        <Icon name="saves" /> Saves
      </SavesButton>

      <Dialog
        ref={ref}
        onClick={handleClick}
        onCancel={(e: React.SyntheticEvent) => {
          e.preventDefault();
          handleClose();
        }}
        data-testid="saves-modal"
      >
        <DialogTitle>
          <Icon name="saves" /> Saves
        </DialogTitle>

        {props.gameStarted && !isKeptLeagueGame && (
          <SmallButton onClick={handleSave} data-testid="save-game-button">
            {props.currentSaveId ? "Update save" : "Save current game"}
          </SmallButton>
        )}
        {isKeptLeagueGame && (
          <EmptyMsg>This league game is saved as you play. Continue it from the schedule.</EmptyMsg>
        )}
        {saveError && <ErrorMsg role="alert">{saveError}</ErrorMsg>}

        <SectionHeading>Saved games</SectionHeading>
        {saves.length === 0 ? (
          <EmptyMsg>{isKeptLeagueGame ? "No other saves." : "No saves yet."}</EmptyMsg>
        ) : (
          <SaveSlotList
            saves={saves}
            resolveName={resolveSaveName}
            onLoad={handleLoad}
            onDelete={handleDelete}
            listTestId="saves-modal-list"
          />
        )}

        <SectionHeading>Import and export</SectionHeading>
        <EmptyMsg>{TRANSFER_NOTE}</EmptyMsg>
        <FileInput
          hidden
          type="file"
          aria-label="Import save from file"
          accept=".json,application/json"
          onChange={handleFileImport}
          disabled={importing}
          data-testid="import-save-file-input"
        />
        {importError && <ErrorMsg data-testid="import-error">{importError}</ErrorMsg>}
        <FileInput
          hidden
          type="file"
          aria-label="Import game history from file"
          accept=".json,application/json"
          onChange={handleImportHistoryFile}
          data-testid="import-history-file-input"
        />
        {historyImportError && (
          <ErrorMsg data-testid="import-history-error">{historyImportError}</ErrorMsg>
        )}
        {historyImportSuccess && (
          <SuccessMsg data-testid="import-history-success">{historyImportSuccess}</SuccessMsg>
        )}

        <CloseButton onClick={handleClose} data-testid="saves-modal-close-button">
          Close
        </CloseButton>
      </Dialog>
    </>
  );
};

export default SavesModal;
