import { appLog } from "@shared/utils/logger";

interface Params {
  /** Async function that deletes a save by ID. */
  deleteSave: (id: string) => Promise<void>;
  /** Called after a successful delete. */
  onDeleted?: (id: string) => void;
  /** Called when delete throws. Defaults to appLog.error. */
  onError?: (msg: string, err: unknown) => void;
}

export interface SaveSlotActionsResult {
  handleDelete: (id: string) => void;
}

/**
 * Shared save-slot actions used by both SavesPage and useSavesModal.
 * Encapsulates delete handling so each consumer only needs to provide its
 * own storage implementation and callbacks.
 */
export const useSaveSlotActions = ({
  deleteSave,
  onDeleted,
  onError,
}: Params): SaveSlotActionsResult => {
  const reportError = onError ?? ((msg, err) => appLog.error(`${msg}:`, err));

  const handleDelete = (id: string) => {
    deleteSave(id)
      .then(() => onDeleted?.(id))
      .catch((err: unknown) => reportError("Failed to delete save", err));
  };

  return { handleDelete };
};
