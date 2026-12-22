import type { RxJsonSchema } from "rxdb";

import type { EngineEventsRecord, EngineGameRecord } from "./types";

/**
 * The layout of `body` is the engine's business: it carries its own number (`format`) and is
 * upgraded when a game is opened, so a change to it needs no new schema version here.
 */
const engineGamesSchema: RxJsonSchema<EngineGameRecord> = {
  version: 0,
  primaryKey: "id",
  type: "object",
  properties: {
    id: { type: "string", maxLength: 128 },
    seasonGameId: { type: "string", maxLength: 128 },
    status: { type: "string", enum: ["live", "final", "settled"], maxLength: 16 },
    updated: { type: "number", minimum: 0, maximum: 9_999_999_999_999, multipleOf: 1 },
    format: { type: "number", minimum: 0, maximum: 9_999, multipleOf: 1 },
    body: { type: "object", additionalProperties: true },
  },
  required: ["id", "seasonGameId", "status", "updated", "format", "body"],
  indexes: ["status", "updated", "seasonGameId"],
};

export const engineGamesCollectionConfig = { schema: engineGamesSchema };

const engineEventsSchema: RxJsonSchema<EngineEventsRecord> = {
  version: 0,
  primaryKey: "id",
  type: "object",
  properties: {
    id: { type: "string", maxLength: 160 },
    gameId: { type: "string", maxLength: 128 },
    inning: { type: "number", minimum: 1, maximum: 9_999, multipleOf: 1 },
    batting: { type: "number", minimum: 0, maximum: 1, multipleOf: 1 },
    events: { type: "array", items: { type: "object", additionalProperties: true } },
  },
  required: ["id", "gameId", "inning", "batting", "events"],
  indexes: ["gameId"],
};

export const engineEventsCollectionConfig = { schema: engineEventsSchema };
