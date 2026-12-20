import { describe, expect, it } from "vitest";

import { repertoire, type Song } from "./repertoire";
import { arrange, instrumentalReply, OrganBook, parkVoice } from "./score";
import { organSamples, SAMPLE_RATE } from "./tonewheel";

const entries = Object.keys(repertoire) as Song[];

describe("ballpark score", () => {
  it("rotates the full book without recent repeats or a different take on resume", () => {
    const book = new OrganBook();
    expect(repertoire.entrance.length).toBeGreaterThanOrEqual(24);
    expect(repertoire.break.length).toBeGreaterThanOrEqual(17);
    for (const song of entries) {
      const versions = new Set<number>();
      for (let i = 0; i < repertoire[song].length; i++) {
        const cue = { song, park: "Comets", key: song + i };
        const piece = book.choose(cue);
        expect(book.choose(cue)).toBe(piece);
        versions.add(piece.version);
      }
      expect(versions.size).toBe(repertoire[song].length);
    }
  });

  it("gives the home team a stable key, drawbar registration and swing", () => {
    const parks = ["Visitors", "Comets", "Locals", "Sharks", "Shamrocks"];
    expect(parkVoice("Comets")).toEqual(parkVoice("Comets"));
    expect(new Set(parks.map((p) => parkVoice(p).transpose)).size).toBeGreaterThan(1);
    expect(new Set(parks.map((p) => parkVoice(p).brightness)).size).toBeGreaterThan(2);
    expect(new Set(parks.map((p) => parkVoice(p).swing)).size).toBeGreaterThan(2);
  });

  it("answers each stop with a soft echo of the same chart in the same park", () => {
    for (const [version, chart] of repertoire.break.entries()) {
      const piece = arrange({ park: "Comets", song: "break", version });
      chart.forEach(([chord], i) => {
        if (chord !== "stop") return;
        const at = (piece.seconds * i) / 4;
        const reply = instrumentalReply(piece, at);
        expect(reply.seconds).toBeCloseTo(piece.seconds / 4);
        expect(reply.voice).toBe(piece.voice);
        expect(reply.version).toBe(version);
        expect(reply.notes).toHaveLength(3);
        for (const note of reply.notes) {
          expect(note.manual).toBe("lower");
          expect(note.at + note.duration).toBeLessThan(reply.seconds);
          expect(piece.notes.some((n) => n.at < at && n.pitch === note.pitch)).toBe(true);
        }
        expect(reply.responses).toEqual([]);
      });
    }
  });

  it("contains playable notes, uncluttered crowd answers, natural tempos and bounded cadences", () => {
    const hooks = new Set<string>();
    let prompts = 0;
    for (const song of entries) {
      for (const [version, chart] of repertoire[song].entries()) {
        const piece = arrange({ song, park: "Comets", version });
        expect(piece.notes.length).toBeGreaterThan(1);
        if (song === "break" || song === "entrance") {
          expect(hooks.has(chart[0][1])).toBe(false);
          hooks.add(chart[0][1]);
        }
        for (const { pitch, at, duration } of piece.notes) {
          expect(pitch).toBeGreaterThan(24);
          expect(pitch).toBeLessThan(92);
          expect(at).toBeGreaterThanOrEqual(0);
          expect(duration).toBeGreaterThan(0);
          expect(at + duration).toBeLessThanOrEqual(piece.seconds + 1e-6);
        }
        for (const { at } of piece.responses)
          expect(piece.notes.some((n) => n.at <= at && n.at + n.duration > at + 0.02)).toBe(false);
        if (piece.responses.length) prompts++;
        if (song === "break") {
          expect(piece.seconds).toBeGreaterThan(5);
          expect(piece.seconds).toBeLessThan(8.5);
        }
        if (song === "entrance") expect(piece.seconds).toBeLessThan(2);
      }
    }
    expect(prompts).toBeGreaterThanOrEqual(5);
  });

  it.each(entries)("synthesizes a bounded %s with a clean tail locally", (song) => {
    const piece = arrange({ song, park: "Comets", version: 0 });
    const pcm = organSamples(piece);
    expect(pcm.length / SAMPLE_RATE).toBeCloseTo(piece.seconds, 4);
    expect(pcm[0]).toBe(0);
    expect(pcm.at(-1)).toBe(0);
    expect(pcm.reduce((m, n) => Math.max(m, Math.abs(n)), 0)).toBeLessThan(0.95);
    expect(pcm.reduce((s, n) => s + n * n, 0) / pcm.length).toBeGreaterThan(0.006);
  });

  it("arranges the opening of the 1908 chorus in triple time", () => {
    const piece = arrange({ song: "stretch", park: "Comets", version: 0 });
    const melody = piece.notes.filter((n) => n.manual === "upper");
    expect(melody.slice(0, 7).map((note) => note.pitch - melody[0].pitch)).toEqual([
      0, 12, 9, 7, 4, 7, 2,
    ]);
    expect(piece.seconds).toBeGreaterThan(9);
    expect(piece.seconds).toBeLessThan(9.72);
  });
});
