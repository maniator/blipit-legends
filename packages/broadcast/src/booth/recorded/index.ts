import type { ClipLibrary } from "./library";
import { createClipLibrary } from "./library";

let shared: ClipLibrary | null = null;

/** The recordings this site serves. Nothing is fetched until the announcers are to be heard. */
export const recordings = (): ClipLibrary =>
  (shared ??= createClipLibrary(`${import.meta.env.BASE_URL}broadcast/booth/`));
