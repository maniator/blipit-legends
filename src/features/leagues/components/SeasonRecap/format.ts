import type { TeamStandingRow } from "@blipit/league";

/** 10–4, or 10–4–1 when there were ties. */
export const formatRecord = ({
  wins,
  losses,
  ties,
}: Pick<TeamStandingRow, "wins" | "losses" | "ties">): string =>
  [wins, losses, ...(ties > 0 ? [ties] : [])].join("–");

/** .714, and 1.000 for a perfect season. Batting averages are written the same way. */
export const formatWinPct = (share: number): string => share.toFixed(3).replace(/^0/, "");

export const signed = (runs: number): string => (runs > 0 ? `+${runs}` : `${runs}`);

const SUFFIXES: Partial<Record<Intl.LDMLPluralRule, string>> = { one: "st", two: "nd", few: "rd" };
const places = new Intl.PluralRules("en", { type: "ordinal" });

/** 1st, 2nd, 3rd. */
export const ordinal = (place: number): string =>
  `${place}${SUFFIXES[places.select(place)] ?? "th"}`;
