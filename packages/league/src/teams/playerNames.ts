import { fnv1a, seededRandom, shuffle } from "../base";
import { FIRST_NAMES, LAST_NAMES } from "./nameConstants";

/** Deals names like cards: none comes back before all of them have been used. */
function createDeck(rng: () => number, names: readonly string[]) {
  const pile: string[] = [];
  return (isFree: (name: string) => boolean): string => {
    if (!pile.some(isFree)) pile.push(...shuffle(rng, [...names]));
    const next = Math.max(0, pile.findIndex(isFree));
    return pile.splice(next, 1)[0];
  };
}

export interface PlayerNamer {
  /** Gives a function that names the players of one team, one per call. */
  startTeam: () => () => string;
}

/**
 * Names the players of all teams that are made together. Nobody shares a last name with a teammate,
 * and a last name comes back in the league only after every other one has been used.
 *
 * It rolls its own dice, so that a longer list of names changes no city, position or rating.
 */
export function createPlayerNamer(seed: string): PlayerNamer {
  const rng = seededRandom(parseInt(fnv1a(`${seed}:player-names`), 16));
  const dealFirst = createDeck(rng, FIRST_NAMES);
  const dealLast = createDeck(rng, LAST_NAMES);
  const used = new Set<string>();

  return {
    startTeam: () => {
      const teammates = new Set<string>();
      return () => {
        const last = dealLast((name) => !teammates.has(name));
        const first = dealFirst((name) => name !== last && !used.has(`${name} ${last}`));
        teammates.add(last);
        used.add(`${first} ${last}`);
        return `${first} ${last}`;
      };
    },
  };
}
