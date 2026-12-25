import type { OrganPiece } from "@blipit/scene3d/timeline/types";

import { createRotation } from "../variety";
import type { Performance } from "./arrange";
import { arrange, shortestSeconds } from "./arrange";
import type { OrganIdentity } from "./identity";
import { REPERTOIRE } from "./repertoire";
import type { Tune } from "./score";

export interface Selection {
  tune: Tune;
  performance: Performance;
}

/** Decides what to play next. Pure apart from remembering what it has already played. */
export interface Organist {
  /** Null when nothing musical fits the time available. */
  choose(piece: OrganPiece, maxSeconds: number): Selection | null;
}

/** Neighboring keys used in turn, so a returning tune is not a carbon copy. */
const KEY_CYCLE = [0, 2, -1, 1, -2];

/** A brief tune should fill at least this much of the wait, so two seconds never stand in for five. */
const MIN_BRIEF_SHARE = 0.5;

export const createOrganist = (name: string, identity: OrganIdentity): Organist => {
  const rotation = createRotation<Tune>(`${name}|repertoire`);
  const plays = new Map<string, number>();
  const tempoOf = (tune: Tune): number => (tune.sung ? 1 : identity.tempo);
  return {
    choose: (piece, maxSeconds) => {
      const lengthOf = (tune: Tune): number => shortestSeconds(tune, tempoOf(tune));
      const fitting = REPERTOIRE[piece].filter((tune) => lengthOf(tune) <= maxSeconds);
      const long = fitting.filter((tune) => !tune.brief);
      const pool =
        long.length > 0
          ? long
          : fitting.filter((tune) => lengthOf(tune) >= maxSeconds * MIN_BRIEF_SHARE);
      if (pool.length === 0) return null;
      const tune = rotation(pool);
      const count = plays.get(tune.id) ?? 0;
      plays.set(tune.id, count + 1);
      const performance = arrange(tune, {
        maxSeconds,
        tempo: tempoOf(tune),
        transpose: tune.sung ? 0 : identity.transpose + KEY_CYCLE[count % KEY_CYCLE.length],
      });
      return performance && { tune, performance };
    },
  };
};
