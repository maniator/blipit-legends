import type { SaveRecord } from "@storage/types";

const activeSlot = "blipit:game:active-save";

/** A reload starts a new JS context with a new seed. The last save chosen in
 * this tab still takes precedence over a different window's newer snapshot. */
export function rememberSlot(id: string) {
  try {
    sessionStorage.setItem(activeSlot, id);
  } catch {
    // Storage may be unavailable. Normal seed and recency matching still works.
  }
}

export function resumeSlot(saves: SaveRecord[], seed?: string) {
  const available = saves.filter((save) => save.stateSnapshot != null);
  try {
    const id = sessionStorage.getItem(activeSlot);
    const active = available.find((save) => save.id === id);
    if (active) return active;
  } catch {
    // Private windows may disallow access to session storage.
  }
  return available.find((save) => save.seed === seed) ?? available[0] ?? null;
}
