import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

/**
 * "Price is aboa-": a recording cut inside its last word is still loud where it ends. The loudness
 * of an MP3 can be read from its frames without decoding them: each holds the volume to play it at.
 */
const FOLDER = `${resolve(dirname(fileURLToPath(import.meta.url)), "../../../../../public/broadcast/booth")}/`;
const KBPS = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160];
/** Steps of a decibel and a half by which a clip must have died down shortly before its end. */
const DIES_DOWN = 14;
/** The same, for a silence in the middle. */
const STOPS = 26;

/** The volume of every frame, for the mono 24 kHz files that `cut.py` writes. */
const volumes = (mp3: Buffer): number[] => {
  const found: number[] = [];
  for (let at = tagLength(mp3); at + 13 <= mp3.length && mp3[at] === 0xff; ) {
    // The volume is the eight bits that follow the first thirty after the header.
    found.push((mp3.readUInt16BE(at + 7) >> 2) & 0xff);
    const padding = (mp3[at + 2] >> 1) & 1;
    at += Math.floor((72_000 * KBPS[mp3[at + 2] >> 4]) / 24_000) + padding;
  }
  return found;
};

const tagLength = (mp3: Buffer): number =>
  mp3.toString("latin1", 0, 3) === "ID3"
    ? 10 + ((mp3[6] << 21) | (mp3[7] << 14) | (mp3[8] << 7) | mp3[9])
    : 0;

/** The longest stop between two words, in seconds. A frame lasts 24 ms. */
const longestStop = (file: string): number => {
  const heard = volumes(readFileSync(`${FOLDER}${file}.mp3`));
  const quiet = Math.max(...heard) - STOPS;
  const words = heard.map((volume) => (volume < quiet ? "-" : "x")).join("");
  const stops = words.replace(/^-+|-+$/g, "").split(/x+/);
  return Math.max(...stops.map((stop) => stop.length)) * 0.024;
};

const stopsShort = (file: string): boolean => {
  const heard = volumes(readFileSync(`${FOLDER}${file}.mp3`));
  expect(heard.length, file).toBeGreaterThan(8);
  // The last two frames are the fade that every clip gets, and their volume says little.
  return Math.max(...heard.slice(0, -2)) - Math.max(...heard.slice(-4, -2)) < DIES_DOWN;
};

const { clips } = JSON.parse(readFileSync(`${FOLDER}manifest.json`, "utf8")) as {
  clips: Record<string, Record<string, string>>;
};

it("ends its recordings after the last word, not inside it", () => {
  const lines = Object.values(clips).flatMap((said) => Object.entries(said));
  const short = lines.filter(([, file]) => stopsShort(file)).map(([words]) => words);
  // The first one reported. A few good clips end on a loud consonant, so the rest is a share.
  expect(short).not.toContain("price is aboard");
  expect(short.length / lines.length, short.join(", ")).toBeLessThan(0.05);
});

// "Lined... to... right... field": the first one reported.
it("says where the ball went without stopping on the way", () => {
  const places = / (to (left|right|center) field|to (left|right) center|up the middle|side)$/;
  const calls = Object.entries(clips.play_by_play).filter(([words]) => places.test(words));
  expect(calls.length).toBeGreaterThan(50);
  const halting = calls.filter(([, file]) => longestStop(file) > 0.25).map(([words]) => words);
  expect(halting).toEqual([]);
});
