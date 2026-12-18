import { POSITION_NAMES } from "@shared/utils/roster";

import { cleanName, spokenName, validName } from "./pronunciation";

const placeholders =
  /^(?:(?:away |home )?(?:player|batter|pitcher)(?: \d+)?|unknown(?: player)?|starting pitcher)$/i;

/** Generated labels, opaque IDs and fixture placeholders are not names. */
export function namedPlayer(name?: string, id?: string, readings?: ReadonlyMap<string, string>) {
  const clean = cleanName(name ?? "");
  if (
    !validName(clean) ||
    clean === id ||
    placeholders.test(clean) ||
    Object.values(POSITION_NAMES).includes(clean)
  )
    return;
  const spoken = spokenName(clean, readings);
  return validName(spoken) ? spoken : undefined;
}

export function rosterNumber(jersey?: number | null) {
  if (typeof jersey === "number" && Number.isInteger(jersey) && jersey >= 0 && jersey <= 99)
    return `number ${jersey}`;
}

export function positionName(code?: string) {
  if (code && Object.hasOwn(POSITION_NAMES, code)) return POSITION_NAMES[code].toLowerCase();
}
