import { visualNoise } from "../materials";
import type { Seat } from "../spectators";
import type { FanStyle } from "./fan";

export interface PartySeat {
  seat: Seat;
  style: FanStyle;
  priority: number;
  companion: -1 | 0 | 1;
}

function pick<T>(values: readonly T[], n: number) {
  return values[Math.floor(n * values.length)];
}

// Shared geometry, with separate faces, clothing and body measurements. The
// seats in each party choose from the appropriate age and affiliation below.
const ages: FanStyle["age"][] = [
  "child",
  "teen",
  "adult",
  "adult",
  "adult",
  "senior",
  "adult",
  "adult",
  "teen",
  "child",
  "adult",
  "adult",
  "senior",
  "adult",
  "adult",
  "adult",
];
const activities: FanStyle["prop"][] = [
  "foam",
  "phone",
  "none",
  "drink",
  "none",
  "none",
  "glove",
  "none",
  "none",
  "popcorn",
  "none",
  "sign",
  "drink",
  "none",
  "phone",
  "none",
];
const teams = ["home", "away", "neutral"] as const;
export const styles: FanStyle[] = teams.flatMap((team, side) =>
  ages.map((age, i) => {
    const seed = side * ages.length + i;
    const sex = (i + side) % 3 === 1 || (i + side) % 5 === 0 ? "female" : "male";
    const young = age === "child" || age === "teen";
    const prop = activities[i];
    const casual = team === "neutral";
    return {
      seed,
      age,
      sex,
      team,
      prop,
      hair:
        sex === "female"
          ? pick(["long", "ponytail", "bob", "curls", "short"] as const, visualNoise(seed, 66))
          : !young && (age === "senior" || i === 4)
            ? "bald"
            : i % 3 === 0
              ? "curls"
              : "short",
      beard:
        !young && sex === "male" && (i + side) % 4 < 2
          ? i % 3 === 0
            ? "moustache"
            : "beard"
          : "none",
      build: pick(["slim", "average", "heavy", "athletic"] as const, visualNoise(seed, 42)),
      cap: visualNoise(seed, 3) < (casual ? 0.18 : 0.48),
      shades: visualNoise(seed, 2) < 0.21 && prop !== "phone",
      shirt: casual
        ? pick(["jacket", "hoodie", "tee", "tee"] as const, visualNoise(seed, 93))
        : pick(["jersey", "tee", "jersey", "hoodie", "jacket"] as const, visualNoise(seed, 91)),
      pants: visualNoise(seed, 5) < 0.34 ? "shorts" : "jeans",
    } satisfies FanStyle;
  }),
);

const wardrobes = teams.map((team) => {
  const available = styles.filter((s) => s.team === team);
  return {
    adult: available.filter((s) => s.age === "adult"),
    child: available.filter((s) => s.age === "child"),
    teen: available.filter((s) => s.age === "teen"),
    senior: available.filter((s) => s.age === "senior"),
  };
});

export function behindPlate(seat: Seat) {
  return seat.y < 11 && seat.p.z < -16 && Math.abs(seat.p.x) < 21;
}

function contiguous(a: Seat, b: Seat) {
  return a.y === b.y && a.yaw === b.yaw && Math.hypot(a.p.x - b.p.x, a.p.z - b.p.z) < 0.69;
}

/** Work in terrace order, breaking at every aisle. A party buys its seats
 * together, so quality changes remove whole groups rather than lone parents. */
export function planAttendance(seats: Seat[]) {
  const people: PartySeat[] = [];
  let i = 0;
  while (i < seats.length) {
    const first = seats[i];
    const n = first.index;
    const size = pick([1, 1, 1, 2, 2, 2, 2, 3, 3, 4, 5], visualNoise(n, 31));
    let count = 1;
    while (
      count < size &&
      i + count < seats.length &&
      contiguous(seats[i + count - 1], seats[i + count])
    )
      count++;
    const priority = visualNoise(n, 53);
    const loyalty = visualNoise(n, 33);
    const side = loyalty < 0.55 ? 0 : loyalty < 0.8 ? 1 : 2;
    const family = count > 1 && visualNoise(n, 17) < 0.42;
    const friends = count > 1 && !family && visualNoise(n, 18) < 0.15;
    for (let j = 0; j < count; j++) {
      const seat = seats[i + j];
      const age =
        family && j === 1
          ? "child"
          : friends || (family && j === 3)
            ? "teen"
            : visualNoise(seat.index, 94) < 0.19
              ? "senior"
              : "adult";
      const group = wardrobes[side][age];
      const index = Math.floor(visualNoise(seat.index, 83) * group.length);
      const candidate = group[index];
      const style =
        people.at(-1)?.style === candidate ? group[(index + 1) % group.length] : candidate;
      const companion = count === 1 ? 0 : j % 2 === 0 && j < count - 1 ? 1 : -1;
      people.push({ seat, style, priority, companion });
    }
    i += count;
  }
  return people;
}
