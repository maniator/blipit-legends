import type { CharacterSpec, TeamRoster } from "@feat/broadcast/renderer/types";

import people from "./people.json";
import { trait } from "./traits";

/** Whose photo face someone has, and what makes it their own. */
export interface Look {
  /** A name in `people.json`. */
  face: string;
  /** Multiplies the face and arms, for complexions the photos don't cover. */
  tint: number;
  /** How much of each beard in `beards.webp` he wears: goatee, full beard, scruff. */
  beard: readonly [goatee: number, full: number, scruff: number];
}

/** Deeper complexions that a photo carries well. */
const TINTS: Readonly<Record<string, readonly number[]>> = {
  "male-adult-12": [1, 1.35, 0.8],
  "military-male-06": [1, 1.4],
  "police-male-01": [1, 0.7],
  "business-male-05": [1, 0.62],
  "construction-male-08": [1, 0.55],
  "male-adult-07": [1, 0.72],
  "male-adult-10": [1, 0.8],
};
const PLAYERS = people.filter((p) => !p.veteran);
const VETERANS = people.filter((p) => p.veteran);
export const VETERAN_FACES: readonly string[] = VETERANS.map((p) => p.face);

const BARE = [0, 0, 0] as const;
const beardOf = (id: string, face: string): Look["beard"] => {
  if (people.find((p) => p.face === face)!.bearded) return BARE;
  const kind = trait(id, "beard");
  const thick = 0.7 + 0.3 * trait(id, "beard-thickness");
  if (kind < 0.12) return [thick, 0, 0];
  if (kind < 0.26) return [0, thick, 0.4];
  if (kind < 0.38) return [0, 0, thick];
  // A few days without shaving.
  if (kind < 0.55) return [0, 0.45 * thick, 0.25];
  return BARE;
};

const finish = (id: string, face: string): Look => {
  const tints = TINTS[face] ?? [1];
  const tint = tints[Math.floor(trait(id, "tint") * tints.length)];
  return { face, tint, beard: beardOf(id, face) };
};

/** The least used face, and among those the one this person is drawn to most. */
const choose = (
  id: string,
  faces: readonly { face: string }[],
  used: ReadonlyMap<string, number>,
): string => {
  const fewest = Math.min(...faces.map(({ face }) => used.get(face) ?? 0));
  const free = faces.filter(({ face }) => (used.get(face) ?? 0) === fewest);
  const pull = ({ face }: { face: string }) => trait(id, `face:${face}`);
  return free.reduce((best, next) => (pull(next) < pull(best) ? next : best)).face;
};

/**
 * Hands out faces so that nobody on a team looks like a teammate. The order depends on who is on
 * the team and nothing else, so players keep their looks from game to game.
 */
export class Casting {
  private readonly looks = new Map<string, Look>();
  private readonly used = new Map<string, Map<string, number>>();

  private readonly farOff: ReadonlySet<string>;

  constructor(rosters: readonly TeamRoster[] = []) {
    this.farOff = new Set(rosters.flatMap(({ bullpen = [] }) => bullpen));
    for (const { everyone } of rosters) {
      const order = [...everyone].sort((a, b) => trait(a, "order") - trait(b, "order"));
      for (const id of order) this.lookOf({ id, kind: "player" });
    }
  }

  lookOf({ id, kind }: Pick<CharacterSpec, "id" | "kind">): Look {
    let look = this.looks.get(id);
    if (!look) {
      const team = kind === "player" ? id.slice(0, id.lastIndexOf(":") + 1) : kind;
      const used = this.used.get(team) ?? new Map<string, number>();
      this.used.set(team, used);
      const face = choose(id, kind === "player" ? PLAYERS : VETERANS, used);
      // When faces run out, the first to be shared are those of relievers, who sit far off in the bullpen.
      used.set(face, (used.get(face) ?? 0) + (this.farOff.has(id) ? 0.1 : 1));
      look = kind === "player" ? finish(id, face) : { face, tint: 1, beard: BARE };
      this.looks.set(id, look);
    }
    return look;
  }
}
