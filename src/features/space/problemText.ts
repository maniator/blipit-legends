import { isOutOfSpace } from "@storage/deviceSpace";

const FULL =
  "This device is out of space, so that couldn\u2019t be saved. Make some room, then try again.";

/** What to tell a player about an error. A full device comes with the browser's own jargon. */
export const problemText = (error: unknown, otherwise: string): string => {
  if (isOutOfSpace(error)) return FULL;
  return error instanceof Error ? error.message : otherwise;
};
