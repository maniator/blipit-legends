import { announce } from "@feat/gameplay/utils/announce";

export type LogAction =
  | { type: "log"; payload: string; preprocessor?: (text: string) => string }
  | { type: "restore"; payload: string[] }
  | { type: "reset" };

export const logReducer = (
  state: { announcements: string[] },
  action: LogAction,
  speak = true,
): { announcements: string[] } => {
  switch (action.type) {
    case "log": {
      const message = action.payload;
      if (speak) announce(message, { preprocessor: action.preprocessor });
      return { ...state, announcements: [message, ...state.announcements] };
    }
    case "restore":
      // Imported snapshots can predate this field or contain invalid values.
      // Never pass prior lines through the live announcement path.
      return {
        announcements:
          Array.isArray(action.payload) && action.payload.every((line) => typeof line === "string")
            ? action.payload
            : [],
      };
    case "reset":
      return { announcements: [] };
    default: {
      const _exhaustive: never = action;
      throw new Error(`No such reducer type as ${(_exhaustive as { type: string }).type}`);
    }
  }
};
