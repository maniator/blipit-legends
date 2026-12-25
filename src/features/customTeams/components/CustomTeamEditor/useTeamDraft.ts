import * as React from "react";

import { generateTeamId } from "@storage/generateId";
import type { TeamWithRoster } from "@storage/types";

import { historyReducer, startHistory } from "./editorHistory";
import type { EditorAction } from "./editorState";
import { initEditorState } from "./editorState";
import { forgetDraft, keepDraft, readDraft } from "./keptDraft";
import { draftText } from "./teamChanges";

/** The team as it is being edited, kept in the tab until it is saved or thrown away. */
export const useTeamDraft = (team: TeamWithRoster | undefined) => {
  const editedId = team?.id;
  const [kept, setKept] = React.useState(() => readDraft(editedId, team?.updatedAt));
  const [savedState] = React.useState(() => initEditorState(team));
  const [history, change] = React.useReducer(
    historyReducer,
    kept?.state ?? savedState,
    startHistory,
  );
  const { state } = history;
  const dispatch = React.useCallback(
    (action: EditorAction) => change({ type: "DO", action, at: Date.now() }),
    [],
  );
  const undo = React.useCallback(() => change({ type: "UNDO" }), []);
  const redo = React.useCallback(() => change({ type: "REDO" }), []);
  // A new team gets its id up front, because its automatic colors come from it.
  const [newTeamId] = React.useState(() => kept?.teamId ?? generateTeamId());
  const teamId = editedId ?? newTeamId;
  // An import saves its player at once, and with it a new date.
  const [savedAt, setSavedAt] = React.useState(team?.updatedAt);

  // Saving updates the team before this closes, which must not bring the draft back.
  const isSaved = React.useRef(false);
  const isChanged = draftText(state) !== draftText(savedState) || Boolean(state.playerAdded);
  React.useEffect(() => {
    if (isSaved.current) return;
    // Looks at the content, so that opening a team, or undoing a change, keeps nothing.
    if (isChanged) keepDraft(editedId, { teamId, savedAt, state });
    else forgetDraft(editedId);
  }, [state, isChanged, editedId, teamId, savedAt]);

  const startOver = () => {
    dispatch({ type: "RESET", state: savedState });
    setKept(null);
  };

  return {
    teamId,
    state,
    savedState,
    dispatch,
    undo,
    redo,
    /** What undo and redo would do now, if anything. */
    lastStep: history.past.at(-1),
    nextStep: history.future.at(-1),
    isChanged,
    /** Work from before a reload was brought back, and nothing was changed since. */
    wasKept: kept?.state === state,
    startOver,
    setSavedAt,
    isSaved,
    forget: () => forgetDraft(editedId),
  };
};
