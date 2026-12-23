import { svgAddress } from "@shared/utils/svgAddress";

import type { LogoTeam, LogoVariant } from "../../art/types";

/** Enough for a few seasons of teams, or for the editor's list of mascots. */
const MOST_KEPT = 300;

const kept = new Map<string, string>();

type Artist = { drawMascot: (team: LogoTeam, variant: LogoVariant) => string };

/** The drawing as an image address. Drawn once per team, since a schedule shows it many times. */
export const logoAddress = (
  { drawMascot }: Artist,
  team: LogoTeam,
  variant: LogoVariant,
): string => {
  const { id, city, nickname, mascot, colors } = team;
  const key = JSON.stringify([
    id,
    city,
    nickname,
    mascot,
    colors.primary,
    colors.secondary,
    variant,
  ]);
  const known = kept.get(key);
  if (known) return known;
  const address = svgAddress(drawMascot(team, variant));
  if (kept.size >= MOST_KEPT) kept.delete(kept.keys().next().value!);
  kept.set(key, address);
  return address;
};
