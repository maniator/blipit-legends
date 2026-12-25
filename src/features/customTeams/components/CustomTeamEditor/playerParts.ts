import type { PlayerLook } from "@storage/types";

/** The parts of a look that are picked, rolled or copied together. */
export const LOOK_PARTS = {
  face: ["face", "tint"],
  body: ["height", "bulk", "softness"],
  gear: [
    "highSocks",
    "longSleeves",
    "battingGloves",
    "battingGloveShade",
    "shoeShade",
    "gloveColor",
    "batColor",
  ],
} as const satisfies Record<string, readonly (keyof PlayerLook)[]>;

export type LookPart = keyof typeof LOOK_PARTS;

export const isLookPart = (value: string): value is LookPart => value in LOOK_PARTS;

/** The pages of one player, in order. Another one only needs a line here and a panel. */
export const PLAYER_TABS = [
  { id: "info", label: "Info" },
  { id: "face", label: "Face" },
  { id: "body", label: "Body" },
  { id: "gear", label: "Gear" },
  { id: "ratings", label: "Ratings" },
] as const;

export type PlayerTab = (typeof PLAYER_TABS)[number]["id"];

/** `from` with one part taken from `source`. */
export const withPart = (from: PlayerLook, source: PlayerLook, part: LookPart): PlayerLook => {
  const picked = LOOK_PARTS[part].map((field) => [field, source[field]]);
  return { ...from, ...(Object.fromEntries(picked) as Partial<PlayerLook>) };
};

/** The parts in which two looks differ. */
export const changedParts = (before: PlayerLook | undefined, after: PlayerLook): LookPart[] =>
  (Object.keys(LOOK_PARTS) as LookPart[]).filter((part) =>
    LOOK_PARTS[part].some((field) => before?.[field] !== after[field]),
  );
