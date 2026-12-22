import type { GroundPoint } from "@feat/broadcast/field/geometry";
import type { State } from "@feat/gameplay/context/index";

import type { Cosmetic } from "./cosmetic";
import { cosmeticFor } from "./cosmetic";
import type { ActorRole, Shot, ShotKind } from "./types";

/** One picture in a sequence, before it has a time. */
type Look = Omit<Shot, "t">;

/** Tastes of the television crew working this game, so two games are not cut alike. */
export interface Crew {
  /** How often they leave the pitcher and batter between pitches. */
  wander: number;
  /** Which side their low infield camera is on. */
  side: "first_base_side" | "third_base_side";
  /** Average seconds they stay on one picture. */
  patience: number;
}

export const crewFor = (state: State): Crew => {
  const taste = cosmeticFor(`crew:${state.gameInstanceId ?? state.teams.join()}`);
  return {
    wander: taste.range(0.25, 0.5),
    side: taste.pick(["first_base_side", "third_base_side"] as const),
    patience: taste.range(2.9, 4.2),
  };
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
const crowdLook = (vary: Cosmetic): Look => ({ ...look("crowd"), focus: vary.pick(SECTIONS) });
const closeOn = (role: ActorRole): Look => look("player_close", role);

/** Takes `count` different looks at random, never the same kind twice running. */
const shuffle = (vary: Cosmetic, looks: Look[], count: number): Look[] => {
  const left = [...looks];
  const chosen: Look[] = [];
  while (chosen.length < count && left.length) {
    const previous = chosen[chosen.length - 1]?.kind;
    const fresh = left.filter((l) => l.kind !== previous);
    const next = vary.pick(fresh.length ? fresh : left);
    left.splice(left.indexOf(next), 1);
    chosen.push(next);
  }
  return chosen;
};

const peopleToWatch = (state: State): Look[] => [
  closeOn("SS"),
  closeOn("CF"),
  closeOn("1B"),
  closeOn("on_deck"),
  closeOn("C"),
  ...([0, 1, 2] as const)
    .filter((base) => state.baseLayout[base])
    .flatMap((base) => {
      const role = `runner_${base + 1}` as ActorRole;
      return [closeOn(role), closeOn(role)];
    }),
];

export type Occasion = "break" | "new_batter" | "between_pitches" | "stretch";

/** The pictures that fill `seconds` before the pitcher comes set. */
export const coverWait = (
  state: State,
  { occasion, seconds, vary }: { occasion: Occasion; seconds: number; vary: Cosmetic },
): Look[] => {
  const crew = crewFor(state);
  const room = Math.max(1, Math.round(seconds / crew.patience));
  const people = peopleToWatch(state);

  if (occasion === "stretch") {
    const middle = [crowdLook(vary), look("dugout"), crowdLook(vary), look("wide")];
    const tour = shuffle(vary, [...middle, look("skyline"), look("scoreboard")], room - 2);
    return [look("overview"), ...tour, look("pitcher_close", "P")].slice(-Math.max(1, room));
  }
  if (occasion === "break") {
    const opening = look(vary.pick(["overview", "skyline", "scoreboard", "wide"]));
    if (room < 3) return [opening];
    const middle = [look("dugout"), crowdLook(vary), look("scoreboard"), closeOn("batter")];
    return [opening, ...shuffle(vary, middle, room - 2), look("pitcher_close", "P")];
  }
  const pitcher = [look("pitcher_close", "P"), look("pitcher_profile", "P")];
  const batter = [look("batter_close", "batter"), look(crew.side, "batter")];
  if (occasion === "new_batter") {
    const opening = vary.chance(0.5) ? look("wide") : closeOn("batter");
    if (room < 2) return [opening];
    const rest = [
      vary.pick(batter),
      ...(room > 3 ? [vary.pick([...people, crowdLook(vary)])] : []),
    ];
    return [opening, ...rest, ...(room > 2 ? [vary.pick(pitcher)] : [])];
  }
  if (room < 2) return [vary.pick([...pitcher, ...batter, look("center_field")])];
  const wandering = vary.chance(crew.wander);
  const aside = [crowdLook(vary), look("dugout"), look("scoreboard"), ...people];
  const pair = vary.chance(0.5)
    ? [vary.pick(pitcher), vary.pick(batter)]
    : [vary.pick(batter), vary.pick(pitcher)];
  if (!wandering) return pair;
  return [vary.pick(aside), vary.pick(pair)];
};

/** The pictures of a home run trot, by crew mood. */
export const coverTrot = (vary: Cosmetic): { after: number; look: Look }[] => {
  const batter = look("runner", "batter");
  const opening = vary.chance(0.35) ? crowdLook(vary) : batter;
  const asides = [crowdLook(vary), look("dugout"), closeOn("P"), look("scoreboard")];
  // One look at the stands is plenty while the hero is still running.
  const middle = shuffle(vary, opening === batter ? asides : asides.slice(1), 2);
  return [
    { after: 1.6, look: opening },
    ...(opening === batter
      ? [
          { after: 5.2, look: middle[0] },
          { after: 8, look: batter },
        ]
      : [{ after: 4.2, look: batter }]),
    { after: 12.5, look: middle[1] },
    { after: 15.2, look: look("face_close", "batter") },
  ];
};

/** How the camera follows a ball in play. */
export const coverContact = (vary: Cosmetic, deep: boolean): ShotKind =>
  deep
    ? vary.pick(["outfield_track", "outfield_track", "outfield_high"])
    : vary.pick(["infield_action", "infield_action", "infield_high"]);
