import type { Drawing } from "./art";
import { donutD, gumboG, noodleN, pickleP } from "./handBuiltFood";
import {
  bisonB,
  foxTailF,
  ghostT,
  knightT,
  otterJ,
  owlO,
  ringedPlanetV,
  rocketR,
} from "./handBuiltMascots";
import type { NamedObject } from "./names";

/** Letters drawn as one piece with their object, for the clubs of the first league. */
const FOOD_CLUBS: readonly { city: string; nickname: string; drawing: Drawing }[] = [
  { city: "donut", nickname: "stomper", drawing: donutD },
  { city: "pickle", nickname: "juggler", drawing: pickleP },
  { city: "noodle", nickname: "whistler", drawing: noodleN },
  { city: "gumbo", nickname: "nibbler", drawing: gumboG },
];

/** These need the letter to be an initial of the city or the nickname, if one is given. */
const MASCOT_LETTERS: readonly { word: string; initial?: string; drawing: Drawing }[] = [
  { word: "fox", initial: "F", drawing: foxTailF },
  { word: "bison", initial: "B", drawing: bisonB },
  { word: "owl", drawing: owlO },
  { word: "knight", initial: "T", drawing: knightT },
  { word: "rocket", initial: "R", drawing: rocketR },
  { word: "voyager", initial: "V", drawing: ringedPlanetV },
  { word: "otter", initial: "J", drawing: otterJ },
  { word: "phantom", initial: "T", drawing: ghostT },
];

export const findFoodClub = (city?: NamedObject, nickname?: NamedObject): Drawing | undefined =>
  FOOD_CLUBS.find((club) => club.city === city?.word && club.nickname === nickname?.word)?.drawing;

export const findMascotLetter = (
  mascot: NamedObject | undefined,
  initials: readonly (string | undefined)[],
): Drawing | undefined =>
  MASCOT_LETTERS.find(
    ({ word, initial }) => word === mascot?.word && (!initial || initials.includes(initial)),
  )?.drawing;
