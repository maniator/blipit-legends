/** Lines spoken by the voice-design model. voices.py renders them; this finds them again. */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { CROWD_LINES, PA_SESSION, PLAYER_SESSIONS, UMPIRE_SESSIONS } from "./cast.mjs";

const fileOf = (cacheDir, { text, voice, take }) => {
  const key = createHash("sha1").update(`${text}|${voice}|${take}`).digest("hex");
  return path.join(cacheDir, `${key}.f32`);
};

/** The model speaks at 24 kHz, like the singers. */
export const loadLine = (cacheDir, line) => {
  const file = fileOf(cacheDir, line);
  if (!existsSync(file)) throw new Error(`Not rendered yet, run voices.py: ${line.text}`);
  const bytes = readFileSync(file);
  return new Float32Array(bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length));
};

/** node designed.mjs <cache> <takes> — writes the lines still to be rendered to jobs.json. */
const [script, cacheDir, takes = "1"] = process.argv.slice(1);
if (script === fileURLToPath(import.meta.url)) {
  mkdirSync(cacheDir, { recursive: true });
  const solo = [...UMPIRE_SESSIONS, ...Object.values(PLAYER_SESSIONS), PA_SESSION].map(
    (session) => session.line,
  );
  const { vendor, fan, dugout, ...crowd } = CROWD_LINES;
  solo.push(...vendor, ...fan, ...dugout);
  const jobs = [
    ...solo.flatMap((line) =>
      Array.from({ length: Number(takes) }, (_, i) => ({ ...line, take: line.take + i })),
    ),
    ...Object.values(crowd).flat(),
  ]
    .map((line) => ({ ...line, file: fileOf(cacheDir, line) }))
    .filter(({ file }) => !existsSync(file));
  writeFileSync(path.join(cacheDir, "jobs.json"), JSON.stringify(jobs, null, 1));
  console.log(`${jobs.length} lines to render`);
}
