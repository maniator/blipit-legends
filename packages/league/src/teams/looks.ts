import type { Body } from "./bodies";
import { clamp, drawBody, SHORTEST, SOFTEST, TALLEST } from "./bodies";
import { BULLPEN_USE, chooseFace, facesAsBefore, finishFace, PLAYER_FACES, trait } from "./faces";
import type { KitShade, PlayerKit, PlayerLook, TeamPlayer } from "./types";

/** What the rule needs to know about a player. */
export type LookWearer = Pick<
  TeamPlayer,
  "id" | "position" | "batting" | "pitching" | "pitchingRole"
> & {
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

const battingGloveShade = (value: number): KitShade =>
  value < 0.4 ? "club" : value < 0.75 ? "black" : "light";
const shoeShade = (value: number): KitShade =>
  value < 0.45 ? "black" : value < 0.75 ? "club" : "light";

export const drawKit = (person: string): PlayerKit => ({
  highSocks: trait(person, "socks") < 0.36,
  longSleeves: trait(person, "sleeves") < 0.3,
  battingGloves: trait(person, "batting-gloves") < 0.85,
  battingGloveShade: battingGloveShade(trait(person, "batting-gloves")),
  shoeShade: shoeShade(trait(person, "cleats")),
  gloveColor: pick(LEATHER, trait(person, "leather")),
  batColor: pick(WOOD, trait(person, "bat")),
});

const isColor = (value: unknown): value is string =>
  typeof value === "string" && /^#[0-9a-f]{6}$/.test(value);
const isShade = (value: unknown): value is KitShade =>
  value === "club" || value === "black" || value === "light";
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null;

export const MIN_PLAYER_WEIGHT_KG = 45;
export const MAX_PLAYER_WEIGHT_KG = 180;

/** Limits that leave room to edit a look beyond what is ever drawn. */
const LIMITS = {
  tint: [0.3, 1.6],
  height: [SHORTEST - 13, TALLEST + 14],
  bulk: [-1, 1],
  softness: [0, SOFTEST],
  weightKg: [MIN_PLAYER_WEIGHT_KG, MAX_PLAYER_WEIGHT_KG],
} as const;

/**
 * Reads a saved or imported look. One that is incomplete, or whose face is no longer in
 * `PLAYER_FACES`, counts as none, so the player is given a new one.
 */
export const parseLook = (value: unknown): PlayerLook | undefined => {
  if (!isObject(value) || !isObject(value.beard)) return undefined;
  const { face, highSocks, longSleeves, battingGloves, gloveColor, batColor } = value;
  const { battingGloveShade, shoeShade } = value;
  const { goatee, full, scruff } = value.beard;
  const { tint, height, bulk, softness, weightKg, heightForGame } = value;
  const numbers = [tint, height, bulk, softness, goatee, full, scruff];
  const choices = [highSocks, longSleeves, battingGloves];
  if (
    !PLAYER_FACES.some((one) => one.face === face) ||
    !numbers.every(Number.isFinite) ||
    !choices.every((choice) => typeof choice === "boolean") ||
    (weightKg !== undefined && (typeof weightKg !== "number" || !Number.isFinite(weightKg))) ||
    (heightForGame !== undefined && typeof heightForGame !== "boolean") ||
    !isShade(battingGloveShade) ||
    !isShade(shoeShade) ||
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
    ...(heightForGame !== undefined && { heightForGame }),
    ...(weightKg !== undefined && { weightKg: within("weightKg") }),
    highSocks: highSocks as boolean,
    longSleeves: longSleeves as boolean,
    battingGloves: battingGloves as boolean,
    battingGloveShade,
    shoeShade,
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
 * Whose faces are shared first when a team has too few: relievers sit far off in the bullpen. All
 * pitchers but the first count as such on a team that doesn't say who relieves.
 */
const relieversOf = (pitchers: readonly LookWearer[]): ReadonlySet<string> => {
  const [, ...others] = pitchers;
  const listed = others.filter(({ pitchingRole }) => pitchingRole === "RP");
  return new Set((listed.length > 0 ? listed : others).map(({ id }) => id));
};

/**
 * How each player on a team looks, by player id.
 *
 * A saved look never changes, not even when a newcomer has the same face as a teammate. The others
 * get a face that nobody on the team has, as long as there are any left. What they get follows from
 * the ids and the ratings, in whatever order the hitters are listed.
 *
 * `seenBefore` is for players who have been in games without a saved look: they get the one that
 * 3D gave them there, whatever faces have been added since.
 */
export const playerLooks = (
  teamId: string,
  { hitters, pitchers }: LookRoster,
  { seenBefore = false }: { seenBefore?: boolean } = {},
): Map<string, PlayerLook> => {
  const looks = new Map<string, PlayerLook>();
  const used = new Map<string, number>();
  const count = (face: string, amount: number) => used.set(face, (used.get(face) ?? 0) + amount);
  const relievers = relieversOf(pitchers);
  const give = (id: string, look: PlayerLook) => {
    const amount = relievers.has(id) ? BULLPEN_USE : 1;
    looks.set(id, look);
    count(look.face, amount);
    const { double } = PLAYER_FACES.find(({ face }) => face === look.face)!;
    if (double && !seenBefore) count(double, amount);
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
    const faces = seenBefore ? facesAsBefore(used) : PLAYER_FACES;
    const { beard, ...face } = finishFace(person, chooseFace(person, faces, used));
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
