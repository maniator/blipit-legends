import type { JerseyFront, JerseyStripes, TeamJersey, TeamRecord } from "./types";

/** What can be on the front of a jersey, starting with what new teams wear. */
export const JERSEY_FRONTS: readonly JerseyFront[] = [
  "hatLogo",
  "shortName",
  "smallMascot",
  "bigMascot",
];
export const JERSEY_STRIPES: readonly JerseyStripes[] = [
  "front",
  "sleeves",
  "frontAndSleeves",
  "pinstripes",
  "none",
];

const oneOf = <T>(options: readonly T[], value: unknown): T | undefined =>
  options.find((option) => option === value);

/** Returns a clean jersey, or undefined when nothing about it was chosen. */
export const parseTeamJersey = (value: unknown): TeamJersey | undefined => {
  if (!value || typeof value !== "object") return undefined;
  const chosen = value as Partial<Record<keyof TeamJersey, unknown>>;
  const front = oneOf(JERSEY_FRONTS, chosen.front);
  const stripes = oneOf(JERSEY_STRIPES, chosen.stripes);
  if (!front && !stripes) return undefined;
  return { ...(front && { front }), ...(stripes && { stripes }) };
};

/** The front a team wears. One that took its logo off the uniforms has its short name there. */
export const jerseyFrontOf = ({ jersey, logo }: Pick<TeamRecord, "jersey" | "logo">): JerseyFront =>
  jersey?.front ?? (logo?.hiddenOnUniforms ? "shortName" : "hatLogo");
