import type { LogoTeam } from "../types";
import { type Character, CHARACTERS } from "./characters";
import { createFinder } from "./findByWord";
import { ball } from "./foods/baseball";
import { BASEBALL_ITEMS, FOODS } from "./foods/foods";
import type { Food } from "./foods/types";
import { wordsOf } from "./look";
import { POSES } from "./poses/poses";
import type { Pose } from "./poses/types";

export type Mascot =
  | { type: "character"; character: Character }
  | { type: "food"; food: Food; pose?: Pose }
  /** A ball, plate or bat whose face the team's name decides by chance. */
  | { type: "baseball"; food?: Food; pose?: Pose };

const findCharacter = createFinder(Object.values(CHARACTERS));
const findFood = createFinder([...Object.values(FOODS), ...Object.values(BASEBALL_ITEMS)]);
const findPose = createFinder(Object.values(POSES));

const pickedMascot = (id: string, pose: Pose | undefined): Mascot | null => {
  if (Object.hasOwn(CHARACTERS, id)) return { type: "character", character: CHARACTERS[id] };
  if (Object.hasOwn(FOODS, id)) return { type: "food", food: FOODS[id].food, pose };
  if (Object.hasOwn(BASEBALL_ITEMS, id)) {
    return { type: "baseball", food: BASEBALL_ITEMS[id].food, pose };
  }
  return null;
};

/** The mascot picked by hand, or else the one the name calls for, nickname before city. */
export const chooseMascot = ({ city, nickname, mascot }: LogoTeam): Mascot => {
  const nicknameWords = wordsOf(nickname);
  const cityWords = wordsOf(city);
  const pose = findPose(nicknameWords)?.pose;

  const picked = mascot === undefined ? null : pickedMascot(mascot, pose);
  if (picked) return picked;

  const character = findCharacter(nicknameWords);
  if (character) return { type: "character", character };

  const food = (findFood(nicknameWords) ?? findFood(cityWords))?.food;
  if (pose) return { type: "food", food: food ?? ball, pose };
  if (food) return { type: "food", food };

  const cityCharacter = findCharacter(cityWords);
  return cityCharacter ? { type: "character", character: cityCharacter } : { type: "baseball" };
};
