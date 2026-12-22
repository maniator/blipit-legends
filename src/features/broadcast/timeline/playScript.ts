import type { PlayEvent } from "@feat/gameplay/context/playEvents";

import type { PlayScript as Script } from "./types";

/** A script that still knows everything about the play it was made from. */
export type PlayScript = Script<PlayEvent>;
