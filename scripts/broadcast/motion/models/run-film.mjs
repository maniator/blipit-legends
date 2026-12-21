#!/usr/bin/env node
/**
 * Films a journey from a standing start on the timeline's own path, seen from the side.
 *
 *   node scripts/broadcast/motion/models/run-film.mjs --out /tmp/run.mp4 --metres 27.4 --seconds 4.4
 *
 * --motion jog, --carry to run through the end, --slow 0.25 for slow motion. Needs ffmpeg.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

import { openModels } from "./open.mjs";

const { values } = parseArgs({
  options: {
    out: { type: "string", default: "run.mp4" },
    motion: { type: "string", default: "run" },
    metres: { type: "string", default: "27.4" },
    seconds: { type: "string", default: "4.4" },
    slow: { type: "string", default: "1" },
    carry: { type: "boolean", default: false },
  },
});
const FPS = 30;
const seconds = Number(values.seconds);
const count = Math.round((seconds * FPS) / Number(values.slow));
const frames = mkdtempSync(path.join(tmpdir(), "run-"));
const { page, close } = await openModels();
try {
  const plan = { motion: values.motion, metres: Number(values.metres), seconds, carry: values.carry }; // prettier-ignore
  for (let i = 0; i < count; i += 1) {
    const image = await page.evaluate(
      ([journey, t]) => window.models.runFrame(journey, t, 960, 540),
      [plan, (i / count) * seconds],
    );
    const file = path.join(frames, `${String(i).padStart(4, "0")}.jpg`);
    writeFileSync(file, Buffer.from(image.split(",")[1], "base64"));
  }
} finally {
  await close();
}
execFileSync("ffmpeg", [
  ...["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", path.join(frames, "%04d.jpg")],
  ...["-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart"],
  values.out,
]);
