import type { Vec3 } from "@feat/broadcast/field/geometry";
import type { Group, Texture } from "three";

import type { QualityLevel } from "../../types";
import { type Batch, createBatches, FLOATS } from "./batches";
import type { CrowdLibrary } from "./library";
import { BODIES, CAPPED as CROWD_CAPPED, Pattern, type Person } from "./people";
import { createPeopleTexture } from "./peopleTexture";

/**
 * The people round a viewer in the stands. The crowd shares a few bodies, which nobody notices from
 * the field, but from a seat the same face three times over is plain to see. So whoever would be a
 * double near the viewer is played by somebody else: from a file only they are in, or, once those
 * have run out, by one of the crowd who is not seen on that side.
 */

/** Bodies in `neighbours.bin`, in order. */
export const GUESTS = {
  woman: [0, 1, 2, 3, 4, 5, 6, 7],
  man: [8, 9, 10, 11, 12, 13, 14, 15],
  boy: [16],
} as const;
type Kind = keyof typeof GUESTS;
/** Those whose hair fits under a cap. */
const CAPPED: ReadonlySet<number> = new Set([14, 16]);

/** How many people may be recast; each is a drawing job of their own. */
const ROOM: Record<QualityLevel, number> = { low: 20, medium: 36, high: 40, ultra: 40 };
/** From this many metres nobody tells two faces apart. */
const NEAR = 5;
/** Someone behind the viewer counts as this much farther away. */
const BEHIND = 2;
/** Doubles farther apart than this, in radians round the viewer, are never in one picture. */
const ONE_VIEW = 1.6;

/** Who plays somebody: a guest, or another body of the crowd that is not seen on that side. */
export interface Double {
  guest: boolean;
  body: number;
}

const guests = (kind: Kind): Double[] => GUESTS[kind].map((body) => ({ guest: true, body }));
const crowd = (...bodies: number[]): Double[] => bodies.map((body) => ({ guest: false, body }));
const ANYONE = [
  ...guests("man"),
  ...guests("woman"),
  ...crowd(...BODIES.man, ...BODIES.woman, BODIES.oldMan, BODIES.oldWoman),
];
/** Who may stand in for whom, best first. */
const UNDERSTUDIES: Record<Kind, readonly Double[]> = {
  woman: [...guests("woman"), ...crowd(...BODIES.woman), ...ANYONE],
  man: [...guests("man"), ...crowd(...BODIES.man), ...ANYONE],
  boy: [...guests("boy"), ...crowd(BODIES.boy, BODIES.girl), ...ANYONE],
};

const kindOf = (body: number): Kind => {
  if (body === BODIES.boy) return "boy";
  return body === BODIES.oldWoman ||
    body === BODIES.girl ||
    (BODIES.woman as readonly number[]).includes(body)
    ? "woman"
    : "man";
};

interface Recasting {
  spot: Vec3;
  /** Those who are not there at all. */
  away: ReadonlySet<number>;
  quality: QualityLevel;
}

/** Who is played by somebody else, by their number, so that the nearest people are all different. */
export const recast = (
  people: readonly Person[],
  { spot: [x, y, z], away, quality }: Recasting,
): Map<number, Double> => {
  const near: { i: number; metres: number; way: number }[] = [];
  people.forEach(({ seat }, i) => {
    const metres = Math.hypot(seat.x - x, seat.y - y, seat.z - z);
    if (metres > NEAR || away.has(i)) return;
    // The game is played in front of the plate, so that is the way everyone faces.
    const ahead = (seat.x - x) * -x + (seat.z - z) * -z > 0;
    const way = Math.atan2(seat.x - x, seat.z - z);
    near.push({ i, metres: ahead ? metres : metres * BEHIND, way });
  });
  near.sort((a, b) => a.metres - b.metres);
  /** Which way everybody already chosen is. */
  const seen = new Map<string, number[]>();
  const directions = ({ guest, body }: Double): number[] => {
    const key = `${guest}${body}`;
    if (!seen.has(key)) seen.set(key, []);
    return seen.get(key)!;
  };
  const cast = new Map<number, Double>();
  for (const { i, way } of near) {
    if (cast.size === ROOM[quality]) break;
    const { body } = people[i]!;
    const themselves = { guest: false, body };
    const unseen = (who: Double): boolean =>
      directions(who).every(
        (at) => Math.abs(Math.atan2(Math.sin(way - at), Math.cos(way - at))) > ONE_VIEW,
      );
    const who = unseen(themselves) ? themselves : UNDERSTUDIES[kindOf(body)].find(unseen);
    if (!who) continue;
    directions(who).push(way);
    if (who !== themselves) cast.set(i, who);
  }
  return cast;
};

/** Their own clothes, unless they came in their club's colours. */
const dressed = (person: Person, { guest, body }: Double): Person => ({
  ...person,
  body,
  cap: person.cap && (guest ? CAPPED : CROWD_CAPPED).has(body),
  pattern: guest && !person.loyal ? Pattern.own : person.pattern,
});

interface Neighbours {
  /** Who plays whom, by their place in the crowd. */
  cast: ReadonlyMap<number, Double>;
  /** Forgets who was drawn last time. */
  begin(): void;
  /** Draws whoever has that seat now, doing what its owner would do. */
  add(i: number, doing: Float32Array, from: number): void;
  flush(): void;
  show(visible: boolean): void;
  dispose(): void;
}

interface NeighbourOptions {
  guests: CrowdLibrary;
  library: CrowdLibrary;
  people: readonly Person[];
  cast: ReadonlyMap<number, Double>;
  letters: Texture;
  seed: number;
  rich: boolean;
  light: number;
}

export const createNeighbours = (group: Group, o: NeighbourOptions): Neighbours => {
  const rows = [...o.cast].map(([i, double]) => dressed(o.people[i]!, double));
  const rowOf = new Map([...o.cast.keys()].map((i, row) => [i, row]));
  const texture = createPeopleTexture(rows, o.seed);
  const batches = createBatches();
  group.add(batches.group);
  const drawn = [...o.cast.values()].map(
    ({ guest, body }): Batch =>
      batches.add({
        ...o,
        library: guest ? o.guests : o.library,
        people: texture,
        body,
        level: 0,
        capacity: 1,
      }),
  );
  return {
    cast: o.cast,
    begin: () => drawn.forEach((batch) => (batch.count = 0)),
    add: (i, doing, from) => {
      const row = rowOf.get(i)!;
      const batch = drawn[row]!;
      batch.data.set(doing.subarray(from, from + FLOATS));
      batch.data[0] = row;
      batch.count = 1;
    },
    flush: () => drawn.forEach((batch) => batch.flush()),
    show: (visible) => {
      batches.group.visible = visible;
    },
    dispose: () => {
      group.remove(batches.group);
      batches.dispose();
      texture.dispose();
    },
  };
};
