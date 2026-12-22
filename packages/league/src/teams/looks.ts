import type { Body } from "./bodies";
import { clamp, drawBody, SHORTEST, SOFTEST, TALLEST } from "./bodies";
import { BULLPEN_USE, chooseFace, finishFace, PLAYER_FACES, trait } from "./faces";
import type { PlayerKit, PlayerLook, TeamPlayer } from "./types";

/** What the rule needs to know about a player. */
export type LookWearer = Pick<TeamPlayer, "id" | "position" | "batting" | "pitching"> & {
  /** Saved with the player. Absent until they have one. */
  look?: unknown;
};

/** The players of one team, or some of them. */
export interface LookRoster {
  hitters: readonly LookWearer[];
  /** The first one starts. */
  pitchers: readonly LookWearer[];
}

const LEATHER = ["#9a5a2c", "#7a4021", "#b27a43", "#33241c", "#5b2d1a"];
const WOOD = ["#c79a63", "#b98550", "#3a2418", "#1d1715", "#8c4a2a"];

const pick = <T>(list: readonly T[], value: number): T =>
  list[Math.min(list.length - 1, Math.floor(value * list.length))];

export const drawKit = (person: string): PlayerKit => ({
  highSocks: trait(person, "socks") < 0.36,
  longSleeves: trait(person, "sleeves") < 0.3,
  battingGloves: trait(person, "batting-gloves") < 0.85,
  gloveColor: pick(LEATHER, trait(person, "leather")),
  batColor: pick(WOOD, trait(person, "bat")),
});

const isColor = (value: unknown): value is string =>
  typeof value === "string" && /^#[0-9a-f]{6}$/.test(value);
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

/** Limits that leave room to edit a look beyond what is ever drawn. */
const LIMITS = {
  tint: [0.3, 1.6],
  height: [SHORTEST - 13, TALLEST + 14],
  bulk: [-1, 1],
  softness: [0, SOFTEST],
} as const;

/**
 * Reads a saved or imported look. One that is incomplete, or whose face is no longer in
 * `PLAYER_FACES`, counts as none, so the player is given a new one.
 */
export const parseLook = (value: unknown): PlayerLook | undefined => {
  if (!isObject(value) || !isObject(value.beard)) return undefined;
  const { face, highSocks, longSleeves, battingGloves, gloveColor, batColor } = value;
  const { goatee, full, scruff } = value.beard;
  const { tint, height, bulk, softness } = value;
  const numbers = [tint, height, bulk, softness, goatee, full, scruff];
  const choices = [highSocks, longSleeves, battingGloves];
  if (
    !PLAYER_FACES.some((one) => one.face === face) ||
    !numbers.every(Number.isFinite) ||
    !choices.every((choice) => typeof choice === "boolean") ||
    !isColor(gloveColor) ||
    !isColor(batColor)
  )
    return undefined;
  const within = (name: keyof typeof LIMITS) => {
    const [low, high] = LIMITS[name];
    return clamp(value[name] as number, low, high);
  };
  const share = (amount: unknown) => clamp(amount as number, 0, 1);
  return {
    face: face as string,
    tint: within("tint"),
    beard: { goatee: share(goatee), full: share(full), scruff: share(scruff) },
    height: within("height"),
    bulk: within("bulk"),
    softness: within("softness"),
    highSocks: highSocks as boolean,
    longSleeves: longSleeves as boolean,
    battingGloves: battingGloves as boolean,
    gloveColor,
    batColor,
  };
};

/** The steps in which the game counts ratings. A new body leans on the same ones. */
const STEPS = [-20, -10, -5, 0, 5, 10, 20];
const AVERAGE_RATING = 60;
const lean = (rating = AVERAGE_RATING): number => {
  const off = rating - AVERAGE_RATING;
  return STEPS.reduce((a, b) => (Math.abs(b - off) < Math.abs(a - off) ? b : a)) / 20;
};

const rounded = (value: number): number => Math.round(value * 100) / 100;

const bodyOf = ({ id, position, batting, pitching }: LookWearer, pitches: boolean): Body => {
  const { height, bulk, softness } = drawBody(id, {
    position: pitches ? "P" : position,
    power: lean(batting?.power),
    speed: lean(batting?.speed),
    velocity: lean(pitching?.velocity),
    stamina: lean(pitching?.stamina ?? batting?.stamina),
  });
  return { height: rounded(height), bulk: rounded(bulk), softness: rounded(softness) };
};

/**
 * How each player on a team looks, by player id.
 *
 * A saved look never changes, not even when a newcomer has the same face as a teammate. The others
 * get a face that nobody on the team has, as long as there are any left. What they get follows from
 * the ids and the ratings, in whatever order the hitters are listed.
 */
export const playerLooks = (
  teamId: string,
  { hitters, pitchers }: LookRoster,
): Map<string, PlayerLook> => {
  const looks = new Map<string, PlayerLook>();
  const used = new Map<string, number>();
  const relievers = new Set(pitchers.slice(1).map(({ id }) => id));
  const give = (id: string, look: PlayerLook) => {
    looks.set(id, look);
    used.set(look.face, (used.get(look.face) ?? 0) + (relievers.has(id) ? BULLPEN_USE : 1));
  };

  const everyone = [...hitters, ...pitchers];
  for (const { id, look } of everyone) {
    const saved = parseLook(look);
    if (saved && !looks.has(id)) give(id, saved);
  }
  const pitching = new Set(pitchers.map(({ id }) => id));
  const without = everyone
    .filter(({ id }) => !looks.has(id))
    .map((player) => ({ player, person: `${teamId}:${player.id}` }))
    .sort((a, b) => trait(a.person, "order") - trait(b.person, "order"));
  for (const { player, person } of without) {
    if (looks.has(player.id)) continue;
    const { beard, ...face } = finishFace(person, chooseFace(person, PLAYER_FACES, used));
    give(player.id, {
      ...face,
      beard: {
        goatee: rounded(beard.goatee),
        full: rounded(beard.full),
        scruff: rounded(beard.scruff),
      },
      ...bodyOf(player, pitching.has(player.id)),
      ...drawKit(person),
    });
  }
  return looks;
};
