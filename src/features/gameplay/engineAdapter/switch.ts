import { fnv1a } from "@storage/hash";

/** Set to "1" in this browser to play exhibition games on the new engine. For tests and previews. */
export const NEW_ENGINE_KEY = "_newEngine";

export const isNewEngineOn = (): boolean => {
  try {
    return localStorage.getItem(NEW_ENGINE_KEY) === "1";
  } catch {
    return false;
  }
};

/** Set to "1" next to it for a person trying the new engine out: shows how each swing came about. */
export const ENGINE_TRIAL_KEY = "_newEngineTrial";

export const isEngineTrial = (): boolean => {
  try {
    return isNewEngineOn() && localStorage.getItem(ENGINE_TRIAL_KEY) === "1";
  } catch {
    return false;
  }
};

export const setEngineTrial = (on: boolean): void => {
  try {
    for (const key of [NEW_ENGINE_KEY, ENGINE_TRIAL_KEY]) {
      if (on) localStorage.setItem(key, "1");
      else localStorage.removeItem(key);
    }
  } catch {
    // Without storage today's engine plays, as always.
  }
};

/**
 * Opening any page with `?engine=new` switches this browser to the new engine for exhibition
 * games, and `?engine=today` switches it back. The address is cleaned up afterwards.
 */
export const followEngineLink = (): void => {
  const url = new URL(window.location.href);
  const wanted = url.searchParams.get("engine");
  if (wanted !== "new" && wanted !== "today") return;
  setEngineTrial(wanted === "new");
  url.searchParams.delete("engine");
  window.history.replaceState(window.history.state, "", url);
};

/**
 * Turns the seed a person typed into one the generator can read. A seed the app made itself, up
 * to 32 bits in base 36, stays as it is. Any other text counts in full, so that "review-1" and
 * "review-2" are different games.
 */
export const readableSeed = (text: string): string => {
  const seed = text.trim().toLowerCase();
  if (seed === "") return seed;
  const plain = /^[0-9a-z]{1,7}$/.test(seed) && parseInt(seed, 36) < 2 ** 32;
  return plain ? seed : parseInt(fnv1a(seed), 16).toString(36);
};
