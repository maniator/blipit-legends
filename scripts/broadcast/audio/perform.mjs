/** Directed performances: perform.py renders them, this lists them and finds them again. */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { loadLine } from "./designed.mjs";
import { PERFORMANCES } from "./directions.mjs";
import { cutInto } from "./dsp.mjs";

const RATE = 24000;
const hash = (text) => createHash("sha1").update(text).digest("hex");
const readWave = (file) => {
  const bytes = readFileSync(file);
  return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
};

const personOf = ({ line, pick }) => hash(`${line.text}|${line.voice}|${line.take}|${pick}`);
const fileOf = (cacheDir, { like, style, text, take }) =>
  path.join(cacheDir, `${hash(`${personOf(like)}|${style}|${text}|${take}`)}.f32`);

export const loadPerformance = (cacheDir, name) => {
  const file = fileOf(cacheDir, PERFORMANCES[name]);
  if (!existsSync(file)) throw new Error(`Not performed yet, run perform.py: ${name}`);
  return readWave(file);
};

/** Saves the clip a person is recognized by, for perform.py to follow. */
const introduce = (cacheDir, like) => {
  const file = path.join(cacheDir, `${personOf(like)}.wav`);
  if (!existsSync(file)) {
    const wave = loadLine(cacheDir, like.line);
    const pieces = like.clips.length > 1 ? cutInto(wave, RATE, like.clips.length) : [wave];
    const piece = pieces[like.clips.indexOf(like.pick)];
    const input = ["-f", "f32le", "-ar", `${RATE}`, "-ac", "1", "-i", "-"];
    const result = spawnSync("ffmpeg", ["-y", "-v", "error", ...input, file], {
      input: Buffer.from(piece.buffer, piece.byteOffset, piece.byteLength),
    });
    if (result.status !== 0) throw new Error(result.stderr.toString());
  }
  return file;
};

/** node perform.mjs <cache> <takes> — writes the lines still to be performed. */
const [script, cacheDir, takes = "2"] = process.argv.slice(1);
if (script === fileURLToPath(import.meta.url)) {
  const jobs = Object.entries(PERFORMANCES)
    .flatMap(([name, performance]) =>
      Array.from({ length: Math.max(Number(takes), performance.take + 1) }, (_, take) => ({
        name,
        take,
        text: `(${performance.style})${performance.text}`,
        reference: introduce(cacheDir, performance.like),
        file: fileOf(cacheDir, { ...performance, take }),
      })),
    )
    .filter(({ file }) => !existsSync(file));
  writeFileSync(path.join(cacheDir, "performances.json"), JSON.stringify(jobs, null, 1));
  console.log(`${jobs.length} takes to perform`);
}
