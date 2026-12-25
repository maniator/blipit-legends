import type { State } from "@feat/gameplay/context/index";

/**
 * The latest games whose introductions were seen or skipped on this device. Coming back to one of
 * them from Classic, a reload or a save before its first pitch goes straight to that pitch.
 */
const KEY = "broadcastIntroduced";
/** More games than anybody leaves before the first pitch. */
const KEPT = 30;

const introduced = (): string[] => {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(ids) ? ids : [];
  } catch {
    // Without storage the worst that happens is a second introduction.
    return [];
  }
};

export const rememberIntroduced = ({ gameInstanceId }: State): void => {
  if (!gameInstanceId) return;
  const ids = [...introduced().filter((id) => id !== gameInstanceId), gameInstanceId];
  try {
    localStorage.setItem(KEY, JSON.stringify(ids.slice(-KEPT)));
  } catch {
    // As above.
  }
};

export const wasIntroduced = ({ gameInstanceId }: State): boolean =>
  gameInstanceId !== undefined && introduced().includes(gameInstanceId);
