import type { TeamColors } from "@storage/types";

export interface LogoTeam {
  id: string;
  city: string;
  nickname: string;
  colors: TeamColors;
  /** A mascot picked by hand, as an id from `MASCOT_OPTIONS`. Without one, the name decides. */
  mascot?: string;
}

/** "small" reads at 24px; "cap" sits straight on a cap of the main color. */
export type LogoVariant = "full" | "small" | "cap";
