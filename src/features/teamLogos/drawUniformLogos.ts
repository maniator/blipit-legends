import type { DrawLogos } from "@blipit/scene3d/renderer/types";

import { chestLogo } from "./chestLogo";
import { logoTeamOf } from "./logoTeam";

/**
 * The logos on a team's uniforms, in its colors on the field, which differ from its own when two
 * teams look alike. Null for a team that wears none, or isn't saved any more.
 */
export const drawUniformLogos: DrawLogos = async ({ logo: saved, primary, secondary, home }) => {
  if (!saved) return null;
  const art = await import("./art");
  const colors = { primary, secondary };
  const team = logoTeamOf({ ...saved, colors });
  const chest = chestLogo(art, saved, { colors, site: home ? "home" : "road" });
  const plainCaps = saved.logo?.hiddenOnUniforms;
  if (plainCaps && !chest) return null;
  return {
    ...(chest && { chest }),
    ...(!plainCaps && {
      mascot: art.drawMascot(team, "full"),
      letter: art.drawCapLetter(team),
    }),
  };
};
