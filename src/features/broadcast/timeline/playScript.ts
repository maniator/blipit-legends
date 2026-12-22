import type { PlayScript as Script } from "@blipit/scene3d/timeline/types";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";

/** A script that still knows everything about the play it was made from. */
export type PlayScript = Script<PlayEvent>;
