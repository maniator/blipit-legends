import type { DrawFieldLogo } from "@blipit/scene3d/renderer/types";

import { logoTeamOf } from "./logoTeam";

/**
 * The home team's logo to paint on the grass, in its colors on the field. It is the drawing for
 * caps, whose few details and wide light edge read from the upper deck. Null for a team that isn't
 * saved any more. Teams that keep the logo off their uniforms still have it on the field.
 */
export const drawFieldLogo: DrawFieldLogo = async ({ logo: saved, primary, secondary }) => {
  if (!saved) return null;
  const { drawMascot } = await import("./art");
  return drawMascot(logoTeamOf({ ...saved, colors: { primary, secondary } }), "cap");
};
