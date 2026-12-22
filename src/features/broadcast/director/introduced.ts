import type { State } from "@feat/gameplay/context/index";

/**
 * The game whose introductions this tab has seen or skipped. Coming back to it from Classic, from
 * a reload or from a save before its first pitch goes straight to that pitch.
 */
const KEY = "broadcastIntroduced";

export const rememberIntroduced = ({ gameInstanceId }: State): void => {
  try {
    if (gameInstanceId) sessionStorage.setItem(KEY, gameInstanceId);
  } catch {
    // Without storage the worst that happens is a second introduction.
  }
};

export const wasIntroduced = ({ gameInstanceId }: State): boolean => {
  try {
    return Boolean(gameInstanceId) && sessionStorage.getItem(KEY) === gameInstanceId;
  } catch {
    return false;
  }
};
