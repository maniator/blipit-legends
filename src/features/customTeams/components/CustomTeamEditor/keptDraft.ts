import type { EditorState } from "./editorState";

/** A team that was being edited when its page went away. */
type KeptDraft = {
  teamId: string;
  /** Of the saved team, so that a draft of an older version isn't brought back. */
  savedAt?: string;
  state: EditorState;
};

const key = (teamId: string | undefined) => `teamDraft:${teamId ?? "new"}`;

export const forgetDraft = (teamId: string | undefined): void => {
  try {
    sessionStorage.removeItem(key(teamId));
  } catch {
    // Storage is blocked, so nothing was kept either.
  }
};

/**
 * Keeps unsaved work in the tab's session storage, so that a reload, the browser's back button or
 * a phone that closes the tab doesn't lose it. Pass no `editedId` for a new team.
 */
export const keepDraft = (editedId: string | undefined, draft: KeptDraft): void => {
  try {
    const state = { ...draft.state, error: "", problems: undefined };
    sessionStorage.setItem(key(editedId), JSON.stringify({ ...draft, state }));
  } catch {
    forgetDraft(editedId);
  }
};

export const readDraft = (
  editedId: string | undefined,
  savedAt: string | undefined,
): KeptDraft | null => {
  try {
    const draft = JSON.parse(sessionStorage.getItem(key(editedId)) ?? "null");
    const lists = [draft?.state?.lineup, draft?.state?.bench, draft?.state?.pitchers];
    const isWhole = Boolean(draft?.teamId) && lists.every(Array.isArray);
    return isWhole && draft.savedAt === savedAt ? draft : null;
  } catch {
    return null;
  }
};
