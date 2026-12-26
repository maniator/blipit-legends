import type { TeamLogoChoice } from "./types";

/** Longest mascot id that can be saved. */
export const MASCOT_ID_LENGTH = 32;

/**
 * Returns a clean logo choice, or undefined when nothing in it was chosen. An id that this
 * version of the app can't draw is kept, because it may come from a newer one.
 */
export const parseTeamLogo = (value: unknown): TeamLogoChoice | undefined => {
  if (!value || typeof value !== "object") return undefined;
  const { mascot, hiddenOnUniforms } = value as Partial<Record<keyof TeamLogoChoice, unknown>>;
  const isId =
    typeof mascot === "string" && mascot.length <= MASCOT_ID_LENGTH && /^[a-z]+$/i.test(mascot);
  const isHidden = hiddenOnUniforms === true;
  if (!isId && !isHidden) return undefined;
  return { ...(isId && { mascot }), ...(isHidden && { hiddenOnUniforms }) };
};
