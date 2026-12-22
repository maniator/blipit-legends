import type { OrganPiece } from "@feat/broadcast/timeline/types";
import { describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { createOrganIdentity } from "./identity";
import { createOrganist } from "./organist";
import { REPERTOIRE } from "./repertoire";
import { parseChord, parseChords, parseMelody } from "./score";
import { drawbarHarmonics } from "./tone";

const PARKS = ["Mesa Foxes", "Harbor Kites", "Lakeview Larks", "Ironport Rails", "Dune Owls"];
const organistFor = (park: string) => createOrganist(park, createOrganIdentity(park));
const PIECES = Object.keys(REPERTOIRE) as OrganPiece[];

describe("organist", () => {
  it("plays the same program for the same park, and another elsewhere", () => {
    const program = (park: string) => {
      const organist = organistFor(park);
      return Array.from({ length: 12 }, () => organist.choose("at_bat", 9)!.tune.id).join();
    };
    expect(program("Mesa Foxes")).toBe(program("Mesa Foxes"));
    expect(new Set(PARKS.map(program)).size).toBe(PARKS.length);
  });

  it("changes the program between games but keeps the instrument", () => {
    const first = (game: string) => {
      const organist = createOrganist(`Mesa Foxes|${game}`, createOrganIdentity("Mesa Foxes"));
      return Array.from({ length: 8 }, () => organist.choose("at_bat", 9)!.tune.id).join();
    };
    expect(first("game 1")).not.toBe(first("game 2"));
  });

  it("gives parks different instruments", () => {
    const voices = PARKS.map((park) => JSON.stringify(createOrganIdentity(park)));
    expect(new Set(voices).size).toBe(PARKS.length);
  });

  it.each(PIECES)("has something for %s within a normal break", (piece) => {
    PARKS.forEach((park) => {
      const choice = organistFor(park).choose(piece, 12);
      expect(choice).not.toBeNull();
      expect(choice!.performance.duration).toBeLessThanOrEqual(12);
    });
  });

  it.each(["clap", "tension"] as const)("fits a varied %s between two pitches", (piece) => {
    PARKS.forEach((park) => {
      const organist = organistFor(park);
      const heard = Array.from({ length: 8 }, () => organist.choose(piece, 4.6)?.tune.id);
      expect(heard).not.toContain(undefined);
      expect(new Set(heard).size).toBeGreaterThan(3);
    });
  });

  // Seconds the cues allow while the teams change sides: Brisk at its shortest and usual, then Fast.
  it.each([3.27, 4.2, 1.97])("fits a varied tune into a %s second change of sides", (seconds) => {
    PARKS.forEach((park) => {
      const organist = organistFor(park);
      const heard = Array.from({ length: 10 }, () => organist.choose("half_inning", seconds));
      heard.forEach((choice) => {
        expect(choice).not.toBeNull();
        expect(choice!.performance.duration).toBeLessThanOrEqual(seconds);
        expect(choice!.performance.duration).toBeGreaterThanOrEqual(seconds / 2);
      });
      const ids = heard.map((choice) => choice!.tune.id);
      expect(new Set(ids).size).toBeGreaterThanOrEqual(5);
      ids.slice(1).forEach((id, i) => expect(id).not.toBe(ids[i]));
    });
  });

  it("keeps brief tunes out of waits with room for a longer one", () => {
    for (const piece of ["half_inning", "pregame", "pitching_change"] as const) {
      const organist = organistFor("Dune Owls");
      for (let i = 0; i < 30; i++) expect(organist.choose(piece, 17)!.tune.brief).toBeFalsy();
    }
  });

  it("finishes every brief tune on its home chord", () => {
    const brief = Object.values(REPERTOIRE)
      .flat()
      .filter((tune) => tune.brief);
    expect(brief.length).toBeGreaterThan(15);
    brief.forEach((tune) => {
      const last = parseMelody(tune).at(-1)!;
      expect((last.midi - parseChord(tune.key).root) % 12, tune.id).toBe(0);
      expect(parseChords(tune).at(-1)!.root, tune.id).toBe(parseChord(tune.key).root);
    });
  });

  it("has a strikeout sting for the slowest organist", () => {
    const slow = { ...createOrganIdentity("Mesa Foxes"), tempo: 0.95 };
    // The cue allows 4 seconds, less the moment before the first note.
    expect(createOrganist("slow", slow).choose("strikeout", 3.97)).not.toBeNull();
  });

  it("stays silent rather than playing a scrap", () => {
    expect(organistFor("Mesa Foxes").choose("half_inning", 1)).toBeNull();
  });

  it("fills a long break with more than one chorus", () => {
    const { performance } = organistFor("Harbor Kites").choose("half_inning", 60)!;
    expect(performance.duration).toBeGreaterThan(24);
  });

  it("does not repeat itself close together over complete games", () => {
    for (const seed of [11, 42]) {
      const organist = organistFor("Mesa Foxes");
      const heard: string[] = [];
      let batter: string | undefined;
      let half = -1;
      const { events } = playGame(seed);
      for (const { before } of events) {
        const { inning, atBat, batterIndex, lineupOrder } = before;
        const nextHalf = inning * 2 + atBat;
        if (nextHalf !== half) heard.push(organist.choose("half_inning", 25)!.tune.id);
        const next = lineupOrder[atBat][batterIndex[atBat]];
        if (next !== batter) heard.push(organist.choose("at_bat", 8)!.tune.id);
        half = nextHalf;
        batter = next;
      }
      expect(heard.length).toBeGreaterThan(60);
      heard.forEach((id, i) => expect(heard.slice(Math.max(0, i - 5), i)).not.toContain(id));
      expect(new Set(heard).size).toBeGreaterThan(30);
    }
  });
});

describe("drawbars", () => {
  it("keeps every registration equally loud", () => {
    ["888000000", "868864224", "808808008"].forEach((stops) =>
      expect(Math.hypot(...drawbarHarmonics(stops))).toBeCloseTo(1, 5),
    );
  });
});
