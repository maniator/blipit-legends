import { jerseyFrontOf } from "@blipit/league";
import type { TeamDrawings } from "@blipit/scene3d/renderer/types";
import { uniformColors } from "@shared/utils/teamColors";

import type { TeamColors } from "@storage/types";

import { logoTeamOf, type TeamWithLogo } from "./logoTeam";

type LogoArt = typeof import("./art");

interface Jersey {
  colors: TeamColors;
  site: "home" | "road";
}

/** The logo on the front of a team's jersey, or null for one that says its short name there. */
export const chestLogo = (
  { drawCapLetter, drawMascot }: Pick<LogoArt, "drawCapLetter" | "drawMascot">,
  team: TeamWithLogo,
  { colors, site }: Jersey,
): TeamDrawings["chest"] | null => {
  const front = jerseyFrontOf(team);
  if (front === "shortName") return null;
  const drawn = logoTeamOf({ ...team, colors });
  const { cap, jersey, lettering } = uniformColors(colors, site);
  const inCapColor = jersey === cap;
  if (front === "hatLogo") {
    const paleCloth = inCapColor ? undefined : { cloth: jersey, letter: lettering };
    return { picture: drawCapLetter(drawn, paleCloth), size: "small" };
  }
  // On a shirt of its own color the mascot needs the wider light line around it.
  const picture = drawMascot(drawn, inCapColor ? "cap" : "full");
  return { picture, size: front === "bigMascot" ? "big" : "small" };
};
