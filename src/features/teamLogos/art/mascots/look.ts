import { nameHash } from "../nameHash";
import type { LogoTeam } from "../types";
import type { Look } from "./types";

/** Capitals without accents, so that "Peñas" and "PENAS" look the same. */
const plainCapitals = (text: string): string =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();

/** The words of a name in lower case, letters only. Hot dogs are one word, or they would be dogs. */
export const wordsOf = (name: string): string[] =>
  plainCapitals(name)
    .toLowerCase()
    .replace(/\b(hot|corn|chili) (?=dogs?\b)\w+/g, "hotdog")
    .split(/[^a-z]+/)
    .filter(Boolean);

export const createLook = ({ id, city, nickname }: LogoTeam): Look => {
  const [plainId, plainCity, plainNickname] = [id, city, nickname].map(plainCapitals);
  const chance = (topic: string): number =>
    nameHash(`${plainId}|${plainCity}|${plainNickname}${topic}`);
  return {
    letter: /[A-Z0-9]/.exec(plainCity + plainNickname)?.[0] ?? "",
    chance,
    pick: (topic, choices) => choices[Math.floor(chance(topic) * (choices.length - 0.001))],
  };
};
