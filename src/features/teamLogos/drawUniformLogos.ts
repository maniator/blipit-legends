import { logoTeamOf, type TeamWithLogo } from "./logoTeam";

interface UniformLook {
  /** Missing for a team that isn't saved any more. */
  logo?: TeamWithLogo;
  /** Colors on the field, which differ from the team's own when two teams look alike. */
  primary: string;
  secondary: string;
}

/** The mascot for a team's sleeves and the letter for its caps, as SVG. Null for plain uniforms. */
export const drawUniformLogos = async ({ logo, primary, secondary }: UniformLook) => {
  if (!logo || logo.logo?.hiddenOnUniforms) return null;
  const { drawCapLetter, drawMascot } = await import("./art");
  const team = logoTeamOf({ ...logo, colors: { primary, secondary } });
  return { mascot: drawMascot(team, "full"), letter: drawCapLetter(team) };
};
