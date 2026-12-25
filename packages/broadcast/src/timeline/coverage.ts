import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import type { Cosmetic } from "@blipit/scene3d/timeline/cosmetic";
import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";
import type { ActorRole, Shot, ShotKind } from "@blipit/scene3d/timeline/types";
import type { State } from "@feat/gameplay/context/index";

import { weariness } from "./weariness";

/** One picture in a sequence, before it has a time. */
type Look = Omit<Shot, "t">;

/** Tastes of the television crew working this game, so two games are not cut alike. */
export interface Crew {
  /** How often they leave the pitcher and batter between pitches. */
  wander: number;
  /** Average seconds they stay on one picture. */
  patience: number;
}

export const crewFor = (state: State): Crew => {
  const taste = cosmeticFor(`crew:${state.gameInstanceId ?? state.teams.join()}`);
  return { wander: taste.range(0.16, 0.3), patience: taste.range(4, 5.2) };
};

/** Seats the crowd camera can visit: both sides, behind the plate and the bleachers. */
const SECTIONS: readonly GroundPoint[] = [
  [31, 9],
  [-31, 9],
  [14, 26],
  [-14, 26],
  [44, -22],
  [-44, -22],
  [58, -104],
  [-60, -100],
];

const look = (kind: ShotKind, subject: Look["subject"] = null): Look => ({ kind, subject });
export const crowdLook = (vary: Cosmetic): Look => ({
  ...look("crowd"),
  focus: vary.pick(SECTIONS),
});
const closeOn = (role: ActorRole): Look => look("player_close", role);
const runnerOn = (base: 0 | 1 | 2): ActorRole => `runner_${(base + 1) as 1 | 2 | 3}`;

/** The next pitch could change the game, so faces matter more than anything else in the park. */
const isTense = ({ outs, strikes, baseLayout, inning, score }: State): boolean =>
  strikes === 2 &&
  (outs === 2 || Boolean(baseLayout[1] || baseLayout[2])) &&
  (inning >= 7 ? Math.abs(score[0] - score[1]) <= 3 : outs === 2);

/** Somewhere other than the pitcher and batter, and only for a reason: runners come first. */
const lookAway = (state: State, vary: Cosmetic): Look => {
  const { baseLayout } = state;
  const runners = ([2, 1, 0] as const).filter((base) => baseLayout[base]);
  if (runners.length && vary.chance(0.7)) {
    if (baseLayout[0] && !baseLayout[1] && vary.chance(0.5))
      return look("holding_runner", "runner_1");
    return closeOn(runnerOn(runners[0]));
  }
  return vary.pick<() => Look>([
    () => look("dugout"),
    () => crowdLook(vary),
    () => closeOn("on_deck"),
    () => closeOn(vary.pick(["SS", "CF", "1B", "C"] as const)),
  ])();
};

/** Seconds it takes to see two people properly. */
const TWO_LOOKS = 6.2;
/** How worn out a pitcher is when the cameras start to stay with him. */
const TIRED = 0.3;

export type Occasion = "break" | "new_batter" | "between_pitches" | "stretch";

/** Back from a break: where we are, how it looks tonight, then the two people it is about. */
const coverBreak = (vary: Cosmetic, { room, away }: { room: number; away: boolean }): Look[] => {
  const opening = look(
    vary.pick(away ? ["skyline", "scoreboard"] : ["overview", "skyline", "scoreboard", "wide"]),
  );
  if (room < 3) return [opening];
  const between = shuffle(vary, [crowdLook(vary), look("dugout"), closeOn("SS")], room - 3);
  const batter: Look = { ...look("batter_close", "batter"), opens: true };
  return [opening, ...between, { ...look("pitcher_close", "P"), opens: true }, batter];
};

/** Takes `count` different looks at random. */
const shuffle = (vary: Cosmetic, looks: Look[], count: number): Look[] => {
  const left = [...looks];
  const chosen: Look[] = [];
  while (chosen.length < count && left.length)
    chosen.push(...left.splice(Math.floor(vary.next() * left.length), 1));
  return chosen;
};

/** Two looks at the crowd right after each other are one too many: something else goes between. */
const apart = (looks: Look[]): Look[] => {
  const i = looks.findIndex(({ kind }, n) => kind === "crowd" && looks[n + 1]?.kind === "crowd");
  if (i < 0) return looks;
  if (looks.length < 3) return [looks[0], look("dugout")];
  const [from, to] = i + 2 < looks.length ? [i + 2, i + 1] : [i - 1, i];
  return looks.map((one, n) => (n === from ? looks[to] : n === to ? looks[from] : one));
};

/**
 * The pictures that fill `seconds` before the pitcher comes set. The pitcher and the batter are
 * the story; everything else is a glance on the way back to them.
 */
export const coverWait = (
  state: State,
  {
    occasion,
    seconds,
    vary,
    away = false,
  }: {
    occasion: Occasion;
    seconds: number;
    vary: Cosmetic;
    /** People are not where they were: start with a picture that has none of them in it. */
    away?: boolean;
  },
): Look[] => {
  const crew = crewFor(state);
  const room = Math.max(1, Math.round(seconds / crew.patience));

  if (occasion === "stretch") {
    const middle = [crowdLook(vary), look("dugout"), crowdLook(vary), look("wide")];
    const others = [...middle, look("skyline"), look("scoreboard")];
    const tour = apart(shuffle(vary, others, room - 2));
    const whole = [look("overview"), ...tour, look("pitcher_close", "P")];
    if (!away) return whole.slice(-room);
    if (room <= 1) return [look("skyline")];
    return [look("skyline"), ...whole.slice(-(room - 1))];
  }
  if (occasion === "break") return coverBreak(vary, { room, away });

  const size = isTense(state) ? "face" : "waist";
  const pitcher: Look = vary.chance(0.75)
    ? { ...look("pitcher_close", "P"), size }
    : look("pitcher_profile", "P");
  const batter: Look = { ...look("batter_close", "batter"), size };
  if (occasion === "new_batter") {
    const arriving: Look = { ...look("batter_close", "batter"), opens: true };
    if (room < 2) return [arriving];
    if (room < 3) return [arriving, pitcher];
    return vary.chance(0.6)
      ? [arriving, lookAway(state, vary), pitcher]
      : [look("wide"), arriving, pitcher];
  }
  // A manager has to see that his pitcher is tired, so a single picture is of him.
  const either = vary.pick([pitcher, batter]);
  const one = weariness(state) >= TIRED ? pitcher : either;
  if (seconds < TWO_LOOKS) return [one];
  if (vary.chance(crew.wander)) return [lookAway(state, vary), one];
  // One picture held all the way says more than two when nothing much has happened.
  if (vary.chance(0.35)) return [{ ...one, opens: true }];
  return vary.chance(0.5) ? [pitcher, batter] : [batter, pitcher];
};

/**
 * The pictures of a home run trot, by crew mood. The big screen celebrates for about ten seconds,
 * so `onScreen` it takes the place of the first look away from the hitter.
 */
export const coverTrot = (vary: Cosmetic, onScreen = false): { after: number; look: Look }[] => {
  const batter = look("runner", "batter");
  const pitcher: Look = { ...closeOn("P"), size: "waist" };
  const [first, second] = shuffle(vary, [crowdLook(vary), look("dugout"), pitcher], 2);
  return [
    { after: 1.6, look: batter },
    { after: 5, look: onScreen ? look("scoreboard") : first },
    { after: 7.8, look: batter },
    { after: 11.6, look: second },
    { after: 14.4, look: { ...closeOn("batter"), size: "waist" } },
  ];
};

/** How the camera follows a ball in play: always from high behind the plate, never guessing. */
export const coverContact = (deep: boolean): ShotKind =>
  deep ? "outfield_track" : "infield_action";
