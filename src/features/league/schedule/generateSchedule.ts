import {
  generateSchedule as generateScheduleWith,
  type GenerateScheduleInput,
  type GenerateScheduleResult,
} from "@blipit/league";

import { generateSeasonGameId } from "@storage/generateId";

export const generateSchedule = (
  input: Omit<GenerateScheduleInput, "newGameId">,
): GenerateScheduleResult => generateScheduleWith({ ...input, newGameId: generateSeasonGameId });
