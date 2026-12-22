const KEY = "_newEngineTrial";

/** Does this browser show how each swing came about? */
export const showsPitchNotes = (): boolean => {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
};

/**
 * Opening any page with `?engine=new` shows the "Last pitch" card in this browser's games, and
 * `?engine=today` takes it away. The address is cleaned up afterwards.
 */
export const followPitchNoteLink = (): void => {
  const url = new URL(window.location.href);
  const wanted = url.searchParams.get("engine");
  if (wanted !== "new" && wanted !== "today") return;
  try {
    if (wanted === "new") localStorage.setItem(KEY, "1");
    else localStorage.removeItem(KEY);
  } catch {
    // Without storage there is no card, and the game is the same.
  }
  url.searchParams.delete("engine");
  window.history.replaceState(window.history.state, "", url);
};
