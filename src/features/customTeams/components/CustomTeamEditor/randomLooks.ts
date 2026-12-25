import { drawKit, PLAYER_FACES } from "@blipit/league";

import type { PlayerLook } from "@storage/types";

import type { LookPart } from "./playerParts";

type Options = {
  /** The faces of everybody else. A face that nobody has goes first. */
  taken?: readonly string[];
  random?: () => number;
};

const pick = <T>(list: readonly T[], random: () => number): T =>
  list[Math.min(list.length - 1, Math.floor(random() * list.length))];

const randomFace = (own: string, taken: readonly string[], random: () => number): string => {
  // Their own counts as taken as well, or a roll could change nothing.
  const worn = [...taken, own];
  const wearers = (face: string) => worn.filter((one) => one === face).length;
  const fewest = Math.min(...PLAYER_FACES.map(({ face }) => wearers(face)));
  return pick(
    PLAYER_FACES.filter(({ face }) => wearers(face) === fewest),
    random,
  ).face;
};

/** One part of a look, rolled. Only for looks, which no game's dice depend on. */
export const rolled = (
  look: PlayerLook,
  part: LookPart,
  { taken = [], random = Math.random }: Options = {},
): PlayerLook => {
  if (part === "face") return { ...look, face: randomFace(look.face, taken, random), tint: 1 };
  if (part === "gear") return { ...look, ...drawKit(`roll:${random()}`) };
  const rounded = (value: number) => Math.round(value * 100) / 100;
  return {
    ...look,
    height: rounded(173 + random() * 28),
    // Most people are near the middle.
    bulk: rounded(random() + random() - 1),
    softness: rounded(random() * 0.8),
  };
};

/** New looks for several players at once. Nobody gets the face of somebody who keeps theirs. */
export const rollMany = (
  looks: ReadonlyMap<string, PlayerLook>,
  playerIds: readonly string[],
  parts: readonly LookPart[],
  random: () => number = Math.random,
): Record<string, PlayerLook> => {
  const rolling = new Set(playerIds);
  const taken = [...looks].flatMap(([id, { face }]) => (rolling.has(id) ? [] : [face]));
  const next: Record<string, PlayerLook> = {};
  for (const id of playerIds) {
    const look = looks.get(id);
    if (!look) continue;
    next[id] = parts.reduce((so, part) => rolled(so, part, { taken, random }), look);
    taken.push(next[id].face);
  }
  return next;
};
