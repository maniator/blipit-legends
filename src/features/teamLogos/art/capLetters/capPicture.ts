import { nameHash } from "../nameHash";
import type { LogoTeam } from "../types";
import type { Art, Bite } from "./art";
import { croppedTo, place, roundTo } from "./art";
import type { CapColors, PaleCloth } from "./capColors";
import { capColorsFor } from "./capColors";
import { bat } from "./drawings/longThings";
import { ballCap } from "./drawings/workHats";
import { findFoodClub, findMascotLetter } from "./handBuilt";
import type { LetterFrame } from "./letterFrame";
import { drawLetter, frameLetter } from "./letterFrame";
import type { LetterObject } from "./letterObject";
import { HAT_TURN, hatOnTop, throughLetter } from "./letterObject";
import type { Material } from "./materials";
import type { NamedObject } from "./names";
import { findNamedObject, initialOf, withoutAccents } from "./names";
import * as ballpark from "./objects/ballpark";

export interface CapPicture {
  art: Art;
  colors: CapColors;
}

/** For names that say nothing we can draw. The order decides which team gets which. */
const BASEBALL_TWISTS: readonly LetterObject[] = [
  ballpark.ball,
  throughLetter(bat),
  hatOnTop(ballCap, { scale: 1.02 }),
  ballpark.stitchedLetter,
  ballpark.jerseySwoosh,
  ballpark.crossedBats,
  ballpark.bigBall,
  ballpark.fastball,
];

const SPARE_CHARACTERS = "0123456789BLMRS";
const LETTERS_WITH_LEFT_STEM = "BDEFHKLMNPR";

/** Foods you couldn't tell from the letter alone, so they stay as a small extra next to a head. */
const NEEDS_SMALL_TOPPER = new Set([
  "taco",
  "burrito",
  "pretzel",
  "burger",
  "banana",
  "muffin",
  "noodle",
  "gumbo",
]);

const PLAIN_LETTER: LetterObject = { letterBox: [7, 6, 86, 88] };

interface TeamObjects {
  city?: NamedObject;
  nickname?: NamedObject;
}

const objectsFor = (team: LogoTeam): TeamObjects => {
  const named: TeamObjects = {
    city: findNamedObject(team.city),
    nickname: findNamedObject(team.nickname),
  };
  const picked = team.mascot ? findNamedObject(team.mascot) : undefined;
  if (!picked || picked.word === named.nickname?.word) return named;
  const isInFoodClub =
    picked.word === named.city?.word && findFoodClub(named.city, named.nickname) !== undefined;
  return isInFoodClub ? named : { nickname: picked };
};

const materialAlone = (material: Material | undefined): LetterObject =>
  material?.topper
    ? hatOnTop(material.topper, { turn: material.levelTopper ? 0 : HAT_TURN })
    : PLAIN_LETTER;

const bitesOutOf = ({ right, top, width }: LetterFrame): Bite[] => [
  [right - 1, top + 3, width * 0.15],
  [right - width * 0.21, top - 3, width * 0.11],
  [right + 3, top + 19, width * 0.1],
];

const cityTopper = (
  city: NamedObject | undefined,
  object: LetterObject,
  frame: LetterFrame,
  colors: CapColors,
): Art => {
  const topper = city?.material?.topper;
  if (!city || !topper) return [];
  if (object.standsOnTop) {
    return NEEDS_SMALL_TOPPER.has(city.word)
      ? place({ x: frame.right - 8, y: frame.bottom - 4, scale: 0.62 }, topper(colors))
      : [];
  }
  if (city.material?.topperAloneOnly) return [];
  return hatOnTop(topper).inFront?.(colors, frame) ?? [];
};

export const composeCap = (team: LogoTeam, paleCloth?: PaleCloth): CapPicture => {
  const { city, nickname } = objectsFor(team);
  const initials = [initialOf(team.city), initialOf(team.nickname)];
  const plainColors = capColorsFor(team.colors, false, paleCloth);

  const foodClub = findFoodClub(city, nickname);
  if (foodClub) return { art: foodClub(plainColors), colors: plainColors };

  const foodCity = city?.material;
  const colors = foodCity
    ? plainColors
    : capColorsFor(team.colors, (nickname ?? city)?.dark ?? false, paleCloth);
  const mascotLetter = foodCity ? undefined : findMascotLetter(nickname, initials);
  if (mascotLetter) return { art: mascotLetter(colors), colors };

  const name = `${withoutAccents(team.city)} ${withoutAccents(team.nickname)}`;
  const seed = team.id + name.trim().toLowerCase();
  const pickFrom = <T>(options: ArrayLike<T>, salt = ""): T =>
    options[Math.floor(nameHash(seed + salt) * options.length)];
  const character = initials[0] ?? initials[1] ?? pickFrom(SPARE_CHARACTERS);

  const material = nickname?.material ?? foodCity;
  const namedThing = nickname?.object ?? city?.object;
  const twist = city || nickname ? undefined : pickFrom(BASEBALL_TWISTS, "#twist");
  const wanted = namedThing ?? twist ?? materialAlone(material);
  const hasStem = LETTERS_WITH_LEFT_STEM.includes(character);
  const object = hasStem ? wanted : (wanted.withoutStem ?? wanted);

  const frame = frameLetter(character, object.letterBox);
  const style = material
    ? { color: material.color(colors), marks: material.marks?.(colors) }
    : object.letterStyle?.(colors, frame);
  let letter = drawLetter(colors, frame, style);
  // Bites are taken at the top right, which is free only when the letter fills the picture.
  if (object.bitten || (material?.bitten && object.letterBox[1] < 10)) {
    letter = {
      kind: "bitten",
      bites: bitesOutOf(frame),
      path: frame.path,
      stretch: frame.stretch,
      art: letter,
    };
  }
  if (object.withoutStem) {
    const stemEdge = roundTo(frame.toX(21));
    letter = croppedTo(`M${stemEdge} -20H120V120H${stemEdge}Z`, letter);
  }

  return {
    colors,
    art: [
      object.behind?.(colors, frame) ?? [],
      letter,
      object.inFront?.(colors, frame) ?? [],
      nickname?.object ? cityTopper(city, object, frame, colors) : [],
    ],
  };
};
