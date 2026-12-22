/** Old saves move to the new engine in the background, while a list of them can be on screen. */
const SAVES_MOVED = "ballgame:saves-moved";

/** The save was deleted before it could move. */
export class SaveIsGone extends Error {
  constructor(id: string) {
    super(`The save ${id} isn't there any more`);
    this.name = "SaveIsGone";
  }
}

export const tellSavesMoved = (): void => {
  window.dispatchEvent(new Event(SAVES_MOVED));
};

/** @returns What stops it again. */
export const onSavesMoved = (listener: () => void): (() => void) => {
  window.addEventListener(SAVES_MOVED, listener);
  return () => window.removeEventListener(SAVES_MOVED, listener);
};
