import type { EditorAction, EditorPlayer, EditorState, RosterSection } from "./editorState";
import { editorReducer } from "./editorState";

/** One step that can be taken back. */
export interface HistoryStep {
  /** The team before it, or after it once it was taken back. */
  state: EditorState;
  /** What it was, like "Kyle's face". */
  what: string;
  /** The player it was about. */
  playerId?: string;
}

export interface EditorHistory {
  state: EditorState;
  past: readonly HistoryStep[];
  future: readonly HistoryStep[];
  /** What is being typed or dragged, so that it all counts as one step. */
  going?: { key: string; at: number };
}

export type HistoryAction =
  | { type: "DO"; action: EditorAction; at: number }
  | { type: "UNDO" }
  | { type: "REDO" };

const MAX_STEPS = 50;
/** A longer rest than this starts a new step. */
const REST_MS = 1500;

/** Fields that are picked rather than typed or dragged. */
const CHOICES: Readonly<Record<string, true>> = {
  position: true,
  handedness: true,
  throwingHand: true,
};
const FIELD_WORDS: Readonly<Record<string, string>> = {
  jerseyNumber: "number",
  handedness: "batting or throwing side",
  throwingHand: "throwing hand",
};

const nameOf = (player: EditorPlayer | undefined): string => player?.name.trim() || "New player";
const owned = (name: string): string => `${name}’s`;

const playerAt = (state: EditorState, section: RosterSection, index: number) =>
  state[section][index] as EditorPlayer | undefined;

type Description = Omit<HistoryStep, "state"> & { key?: string };

/** What a change is called, and which changes go on from each other. */
const describe = (state: EditorState, action: EditorAction): Description => {
  switch (action.type) {
    case "UPDATE_PLAYER": {
      const player = playerAt(state, action.section, action.index);
      const field = Object.keys(action.player)[0] ?? "";
      const playerId = player?.id;
      const { picked } = action;
      const word = picked ?? FIELD_WORDS[field] ?? field;
      // Each face, button or choice is a step of its own; typing and sliders go on.
      const goesOn = picked ? picked === "body" : !(field in CHOICES);
      return {
        what: `${owned(nameOf(player))} ${word}`,
        playerId,
        ...(goesOn && { key: `${playerId}:${word}` }),
      };
    }
    case "SET_FIELD":
      return { what: `the team’s ${action.field}`, key: `team:${action.field}` };
    case "SET_COLORS":
      return { what: "the team colors", key: "colors" };
    case "SET_JERSEY":
      return { what: "the jersey" };
    case "SET_MASCOT":
    case "SET_LOGO_ON_UNIFORMS":
      return { what: "the mascot" };
    case "ADD_PLAYER":
      return { what: "the new player" };
    case "REMOVE_PLAYER": {
      const player = playerAt(state, action.section, action.index);
      return { what: `removing ${nameOf(player)}`, playerId: player?.id };
    }
    case "SET_LOOKS":
      return { what: action.what };
    case "REORDER":
    case "MOVE_UP":
    case "MOVE_DOWN":
      return { what: "the order" };
    case "TRANSFER_PLAYER":
      return { what: "the swap" };
    case "APPLY_DRAFT":
      return { what: "the new team" };
    case "RESTORE_TEAM":
      return { what: "the original team" };
    case "FILL_ROSTER":
    case "UNDO_DRAFT":
      return { what: "the new players" };
    default:
      return { what: "the last change" };
  }
};

export const startHistory = (state: EditorState): EditorHistory => ({
  state,
  past: [],
  future: [],
});

const step = (
  history: EditorHistory,
  from: "past" | "future",
  to: "past" | "future",
): EditorHistory => {
  const last = history[from].at(-1);
  if (!last) return history;
  const { state, ...words } = last;
  return {
    state: { ...state, error: "" },
    past: [],
    future: [],
    [from]: history[from].slice(0, -1),
    [to]: [...history[to], { ...words, state: history.state }],
  };
};

/** Every change to the team, with the way back and forth. */
export const historyReducer = (history: EditorHistory, event: HistoryAction): EditorHistory => {
  if (event.type === "UNDO") return step(history, "past", "future");
  if (event.type === "REDO") return step(history, "future", "past");
  const { action, at } = event;
  const state = editorReducer(history.state, action);
  if (state === history.state) return history;
  if (action.type === "RESET") return startHistory(state);
  // What went wrong while saving is no change to the team.
  if (action.type === "SET_ERROR") return { ...history, state };
  const { key, ...words } = describe(history.state, action);
  const goesOn = key !== undefined && history.going?.key === key && at - history.going.at < REST_MS;
  return {
    state,
    past: goesOn
      ? history.past
      : [...history.past, { ...words, state: history.state }].slice(-MAX_STEPS),
    future: [],
    ...(key !== undefined && { going: { key, at } }),
  };
};
