import { eyeAt, FAVORITE_SEATS, seatFor } from "@feat/broadcast/renderer/seat/seats";
import { describe, expect, it } from "vitest";

import { buildSeats, SECTIONS } from "../stands";
import { blocks } from "./clearance";
import { GUESTS, recast } from "./neighbours";
import { BODIES, seatCrowd } from "./people";
import { readLibrary } from "./posing.testHelper";

const teams = [
  { name: "VIS", primary: "#0d2b56", secondary: "#c4122f", home: false },
  { name: "HOM", primary: "#1c4fb8", secondary: "#f0e6c8", home: true },
] as unknown as Parameters<typeof seatCrowd>[3];
const seats = buildSeats();
type Quality = Parameters<typeof seatCrowd>[2];
const crowds = (["low", "medium", "high"] as Quality[]).flatMap((quality) =>
  [7, 21].map((seed) => ({ quality, people: seatCrowd(seats, seed, quality, teams) })),
);
const [, , plenty] = crowds as [unknown, unknown, (typeof crowds)[number]];

/** Everyone round a seat, nearest first, and who plays them. */
const faces = ({ people, quality }: (typeof crowds)[number], seat: ReturnType<typeof seatFor>) => {
  const spot = [seat.x, seat.y, seat.z] as const;
  const away = new Set(people.flatMap((p, i) => (blocks(p.seat, [...spot]) ? [i] : [])));
  const cast = recast(people, { spot: [...spot], away, quality });
  const eye = eyeAt(seat);
  return people
    .map((p, i) => ({
      who: cast.get(i)?.guest ? `guest ${cast.get(i)!.body}` : `${cast.get(i)?.body ?? p.body}`,
      body: p.body,
      guest: cast.get(i)?.guest ? cast.get(i)!.body : undefined,
      metres: Math.hypot(p.seat.x - eye[0], p.seat.y - eye[1], p.seat.z - eye[2]),
      way: Math.atan2(p.seat.x - eye[0], p.seat.z - eye[2]),
      gone: away.has(i),
    }))
    .filter((p) => !p.gone)
    .sort((a, b) => a.metres - b.metres);
};
const between = (a: number, b: number): number =>
  Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
const everySection = SECTIONS.flatMap(({ id }) =>
  [0, 0.5, 1].map((row) => seatFor({ section: id, row, place: 0.5 })),
);

describe("the people round a viewer in the stands", () => {
  it("are all in the file, each once", async () => {
    const library = await readLibrary("neighbours");
    const all = Object.values(GUESTS).flat();
    expect([...all].sort((a, b) => a - b)).toEqual(library.bodies.map((_, i) => i));
    for (const [kind, bodies] of Object.entries(GUESTS))
      for (const body of bodies) {
        const { name } = library.bodies[body]!;
        const sort = { man: /^male-adult/, woman: /female/, boy: /^male-child/ }; // prettier-ignore
        expect(name).toMatch(sort[kind as keyof typeof sort]);
      }
  });

  it("never shows the same face twice in one look round, from a seat in every section", () => {
    for (const crowd of crowds)
      for (const seat of [...everySection, ...FAVORITE_SEATS.map((f) => seatFor(f.seat))]) {
        const field = Math.atan2(-seat.x, -seat.z);
        // People right behind the viewer come after everybody they see while the game goes on.
        const near = faces(crowd, seat).filter((p) => p.metres < 4.5 && between(p.way, field) < 1.5); // prettier-ignore
        near.forEach((a, i) =>
          near.slice(i + 1).forEach((b) => {
            if (a.who !== b.who) return;
            expect(
              between(a.way, b.way),
              `section ${seat.section}, row ${seat.row}: ${a.who}`,
            ).toBeGreaterThan(1.5);
          }),
        );
      }
    // Every section of six crowds takes a busy machine more than the usual 20 seconds.
  }, 120_000);

  it("are of the same sort as whoever they stand in for, while there are any", () => {
    const seat = seatFor(FAVORITE_SEATS[0]!.seat);
    const guests = faces(plenty, seat).filter((p) => p.guest !== undefined);
    expect(guests.length).toBeGreaterThan(8);
    const women = guests.filter((p) => (BODIES.woman as readonly number[]).includes(p.body));
    expect((GUESTS.woman as readonly number[]).includes(women[0]!.guest!)).toBe(true);
  });

  it("keeps doubles apart in the rest of the crowd", () => {
    const { people } = plenty;
    let close = 0;
    for (let i = 0; i < people.length; i++)
      for (let k = i + 1; k < Math.min(people.length, i + 6); k++) {
        const [a, b] = [people[i]!, people[k]!];
        if (a.body === b.body && Math.hypot(a.seat.x - b.seat.x, a.seat.z - b.seat.z) < 1.7)
          close++;
      }
    // Only the old and the young, of whom there are few different ones.
    expect(close / people.length).toBeLessThan(0.035);
  });
});
