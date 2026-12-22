/**
 * Real crowds and real hands, from Freesound by way of the FSD50K research set. Every one is
 * dedicated to the public domain (CC0 1.0) by the person who recorded it.
 *
 * node recordings.mjs <cache> downloads them.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { RATE } from "./dsp.mjs";

const REVISION = "ccf1acaff12f3f4a4c10052dddafbb6d22152c9b";
const SOURCE = `https://huggingface.co/datasets/Fhrozen/FSD50k/resolve/${REVISION}/clips`;

const from = (author, split, ids) => ids.map((id) => ({ author, split, id }));

/** Freesound numbers: freesound.org/s/<id>. */
export const RECORDINGS = {
  ballpark: from("eeease", "dev", [354057, 354058]),
  ballpark_applause: from("eeease", "dev", [354056]),
  match_cheer: from("FoolBoyMedia", "dev", [397434]),
  stadium_applause: from("cognito perceptu", "eval", [57587]),
  basket_cheer: from("phillyfan972", "eval", [412162]),
  gym_cheer: from("AlaskaRobotics", "dev", [221567, 221568]),
  hall_applause: from("jentlemen", "dev", [432327, 432329, 432332]),
  boo: from("jayfrosting", "dev", [333391]),
  gasp: from("HowardV", "eval", [264376]),
  aww: from("phmiller42", "dev", [124996]),
  /** Two to ten people clapping once, together. */
  group_clap: from("meisterleise", "dev", [377779, 377780, 377781, 377782, 377783, 377784]),
  /** One pair of hands, once. */
  clap: from(
    "lafashion",
    "dev",
    [
      361706, 361708, 361710, 361712, 361715, 361717, 361719, 361721, 361724, 361725, 361729,
      361730, 361732, 361733,
    ],
  ),
};

const fileOf = (cacheDir, { id }) => path.join(cacheDir, "recordings", `${id}.wav`);

const decode = (file) => {
  if (!existsSync(file)) throw new Error(`${file} is missing: run node recordings.mjs <cache>`);
  const filters = "highpass=f=130,highpass=f=130";
  const output = ["-ac", "1", "-ar", `${RATE}`, "-f", "f32le", "-"];
  const result = spawnSync("ffmpeg", ["-v", "error", "-i", file, "-af", filters, ...output], {
    maxBuffer: 1 << 28,
  });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(result.stderr.toString());
  const { buffer, byteOffset, byteLength } = result.stdout;
  return new Float32Array(buffer.slice(byteOffset, byteOffset + byteLength));
};

/** kind → waves, evened out so quiet and loud recordings can be mixed by ear-level gains. */
export const loadRecordings = (cacheDir) =>
  Object.fromEntries(
    Object.entries(RECORDINGS).map(([kind, list]) => [
      kind,
      list.map((recording) => {
        const wave = decode(fileOf(cacheDir, recording));
        let peak = 0;
        let energy = 0;
        for (const v of wave) {
          peak = Math.max(peak, Math.abs(v));
          energy += v * v;
        }
        if (!peak) throw new Error(`Recording ${recording.id} is silent`);
        // Single claps are mostly silence, so their loudness is their peak.
        const scale = kind.endsWith("clap") ? 1 / peak : 0.12 / Math.sqrt(energy / wave.length);
        return wave.map((v) => v * scale);
      }),
    ]),
  );

const [script, cacheDir] = process.argv.slice(1);
if (script === fileURLToPath(import.meta.url)) {
  if (!cacheDir) throw new Error("Usage: node recordings.mjs <cache dir>");
  mkdirSync(path.join(cacheDir, "recordings"), { recursive: true });
  for (const recording of Object.values(RECORDINGS).flat()) {
    const file = fileOf(cacheDir, recording);
    if (existsSync(file)) continue;
    const response = await fetch(`${SOURCE}/${recording.split}/${recording.id}.wav`);
    if (!response.ok) throw new Error(`${recording.id}: ${response.status}`);
    // Renamed once complete, so an interrupted download is never mistaken for a recording.
    writeFileSync(`${file}.part`, Buffer.from(await response.arrayBuffer()));
    renameSync(`${file}.part`, file);
  }
}
