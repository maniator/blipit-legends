import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";

/** Use a player's recorded arm, or the original deterministic presentation for older rosters. */
export const throwingHand = (
  id: string | null,
  position: string,
  recorded?: "L" | "R",
): "L" | "R" => {
  if (recorded) return recorded;
  const rightOnly = ["C", "2B", "3B", "SS"].includes(position);
  return !rightOnly && cosmeticFor(`throws:${id ?? position}`).chance(0.2) ? "L" : "R";
};
