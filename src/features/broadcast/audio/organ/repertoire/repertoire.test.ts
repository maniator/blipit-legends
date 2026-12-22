import { describe, expect, it } from "vitest";

import { arrange } from "../arrange";
import type { Tune } from "../score";
import { parseChords, parseMelody } from "../score";
import { REPERTOIRE } from ".";

const ALL = Object.values(REPERTOIRE).flat();
const barsOf = (text: string) => text.split("|").filter((bar) => bar.trim()).length;

/** Share of melody time on beats that belongs to the chord underneath. */
const consonance = (tune: Tune): number => {
  const chords = parseChords(tune);
  let inside = 0;
  let total = 0;
  for (const note of parseMelody(tune)) {
    const chord = chords.find((c) => note.at >= c.at - 1e-6 && note.at < c.at + c.length - 1e-6);
    if (!chord || Math.abs(note.at - Math.round(note.at)) > 1e-6) continue;
    total += note.length;
    const interval = (note.midi - chord.root + 120) % 12;
    if (chord.intervals.includes(interval)) inside += note.length;
  }
  return total === 0 ? 1 : inside / total;
};

describe("organ repertoire", () => {
  it.each(ALL.map((tune) => [tune.id, tune] as const))("%s is written correctly", (_, tune) => {
    const melody = parseMelody(tune);
    expect(melody.length).toBeGreaterThan(3);
    expect(barsOf(tune.chords)).toBe(barsOf(tune.melody) - (tune.pickup ? 1 : 0));
    melody.forEach((note) => {
      expect(note.midi).toBeGreaterThanOrEqual(48);
      expect(note.midi).toBeLessThanOrEqual(90);
    });
    if (tune.piece !== "tension" && tune.accompaniment !== "none") {
      expect(consonance(tune)).toBeGreaterThan(0.55);
    }
  });

  it("has unique ids and names a source for everything", () => {
    expect(new Set(ALL.map((tune) => tune.id)).size).toBe(ALL.length);
    ALL.forEach((tune) => expect(tune.source.length).toBeGreaterThan(5));
  });

  it("is large enough to carry a full game", () => {
    expect(REPERTOIRE.at_bat.length).toBeGreaterThanOrEqual(24);
    expect(REPERTOIRE.half_inning.length).toBeGreaterThanOrEqual(12);
    Object.values(REPERTOIRE).forEach((tunes) => expect(tunes.length).toBeGreaterThan(0));
  });

  it("never exceeds the time it is given, at any length", () => {
    for (const tune of ALL) {
      for (const maxSeconds of [3, 5, 8, 14, 25, 45, 90]) {
        const played = arrange(tune, { maxSeconds, transpose: 0, tempo: 1 });
        if (!played) continue;
        expect(played.duration).toBeLessThanOrEqual(maxSeconds + 1e-6);
        const lastNote = Math.max(...played.notes.map((note) => note.at + note.length));
        expect(lastNote).toBeLessThanOrEqual(played.duration + 1e-6);
      }
    }
  });
});
