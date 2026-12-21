import { BOOTH } from "./booth";
import { CRAFT } from "./craft";
import { MOODS } from "./moods";
import type { Exchange } from "./parse";
import { parseBanter } from "./parse";
import { REACTIONS } from "./reactions";
import { STORIES } from "./stories";

export const BANTER: readonly Exchange[] = [BOOTH, CRAFT, MOODS, REACTIONS, STORIES].flatMap(
  parseBanter,
);
