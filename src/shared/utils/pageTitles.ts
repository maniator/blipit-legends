import type { createBrowserRouter } from "react-router";

type Router = Pick<ReturnType<typeof createBrowserRouter>, "state" | "subscribe">;

const GAME = "BlipIt Baseball Legends";

/**
 * What browser tabs, history and bookmarks call each page. Never the name of a team, season or
 * player. The home page and any route missing here keep the title of index.html.
 */
export const PAGE_TITLES: Record<string, string> = {
  "/game": "Exhibition Game",
  "/game/league/:seasonGameId": "League Game",
  "/exhibition/new": "New Exhibition Game",
  "/teams": "Manage Teams",
  "/teams/new": "Create a Team",
  "/teams/:teamId/edit": "Edit a Team",
  "/saves": "Saved Games",
  "/credits": "Credits and Licenses",
  "/contact": "Contact",
  "/stats": "Career Stats",
  "/stats/:teamId": "Career Stats",
  "/stats/:teamId/players/:playerId": "Player Stats",
  "/stats/players/:playerId": "Player Stats",
  "/help/*": "How to Play",
  "/leagues": "Leagues",
  "/leagues/new": "New Season",
  "/leagues/:seasonId": "Season",
  "/leagues/:seasonId/schedule": "Season Schedule",
  "/leagues/:seasonId/games/:seasonGameId": "Box Score",
  "/leagues/:seasonId/teams/:seasonTeamId": "Season Team",
  "/leagues/:seasonId/teams/:seasonTeamId/players/:playerId": "Season Player",
};

/** The parts of the team editor, which are in the address behind the question mark. */
const EDITOR_PARTS: Record<string, string> = { name: "Name", look: "Look", players: "Players" };

const partOf = (path: string, search: string): string => {
  if (path !== "/teams/new" && path !== "/teams/:teamId/edit") return "";
  const params = new URLSearchParams(search);
  const part = params.has("player") ? "Player" : EDITOR_PARTS[params.get("part") ?? ""];
  return part ? `${part}: ` : "";
};

/** Keeps the browser's title in step with the page that is open. */
export const titlePages = (router: Router): void => {
  const homeTitle = document.title;
  const update = ({ initialized, navigation, matches, location }: Router["state"]): void => {
    if (!initialized || navigation.state !== "idle") return;
    const path = `/${matches.flatMap(({ route }) => route.path ?? []).join("/")}`;
    const page = PAGE_TITLES[path];
    document.title = page ? `${partOf(path, location.search)}${page} | ${GAME}` : homeTitle;
  };
  update(router.state);
  router.subscribe(update);
};
