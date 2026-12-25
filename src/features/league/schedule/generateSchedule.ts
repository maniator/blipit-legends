import {
  generateSchedule as generateScheduleWith,
  type GenerateScheduleInput,
  type GenerateScheduleResult,
} from "@blipit/league";

import { generateGameSeed, generateSeasonGameId } from "@storage/generateId";

export const generateSchedule = (
  input: Omit<GenerateScheduleInput, "newGameId" | "newSeed">,
): GenerateScheduleResult =>
  generateScheduleWith({
    ...input,
    newGameId: generateSeasonGameId,
    newSeed: generateGameSeed,
  });
