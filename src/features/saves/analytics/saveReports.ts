import { sendEvent } from "@shared/utils/analytics";

export type SaveAction = "open" | "import" | "export";
export type SaveProblem =
  | "missing"
  | "newer"
  | "damaged"
  | "no_engine"
  | "missing_team"
  | "unreadable"
  | "other";

/** The player tried something with a save and it didn't work. */
export const reportSaveFailed = (action: SaveAction, reason: SaveProblem): void =>
  sendEvent("save_failed", { action, reason });

/** Puts an import's error under a fixed word. Its text can hold a team's name, so it is not sent. */
export const importProblem = (message: string): SaveProblem => {
  if (/^Cannot import save:/.test(message)) return "missing_team";
  if (/newer (version|ruleset)|^Unsupported save version/i.test(message)) return "newer";
  if (/signature|invalid|corrupt/i.test(message)) return "damaged";
  return "other";
};
