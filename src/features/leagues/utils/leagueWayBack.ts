import { appLog } from "@shared/utils/logger";

const KEY = "ballgame:leagueOpenedFrom";

/**
 * Remembers which page the player opened a league from, so that Back on the league returns there.
 * Kept for the visit and not in the link, because Back also has to work after the schedule, a team
 * or a game of that league. A new tab starts at the leagues page.
 */
export const rememberLeagueOpenedFrom = (page: "home" | "leagues"): void => {
  try {
    sessionStorage.setItem(KEY, page);
  } catch (err) {
    appLog.warn("[leagueWayBack] could not remember the page:", err);
  }
};

/** Where Back leads from a league's own page. */
export const leagueWayBack = (): { to: string; text: string; label: string } => {
  let page: string | null = null;
  try {
    page = sessionStorage.getItem(KEY);
  } catch {
    // Storage is blocked: the leagues page is always a good way back.
  }
  return page === "home"
    ? { to: "/", text: "← Home", label: "Back to home" }
    : { to: "/leagues", text: "← Leagues", label: "Back to leagues" };
};
