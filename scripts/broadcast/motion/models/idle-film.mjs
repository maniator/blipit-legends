#!/usr/bin/env node
/**
 * Films people waiting between plays, each following their own idle plan.
 *
 *   node scripts/broadcast/motion/models/idle-film.mjs --out /tmp/idle.mp4 --seconds 12
 *
 * Needs ffmpeg.
 */
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

import { openModels } from "./open.mjs";

const { values } = parseArgs({
  options: {
    out: { type: "string", default: "idle.mp4" },
    seconds: { type: "string", default: "12" },
    fps: { type: "string", default: "24" },
    size: { type: "string", default: "1440x450" },
  },
});
const [width, height] = values.size.split("x").map(Number);
const fps = Number(values.fps);
const count = Math.round(Number(values.seconds) * fps);

const bats = { head: "helmet", glove: "none" };
const CAST = [
  { kind: "outfielder", x: -4.2, z: -0.4 },
  { kind: "infielder", x: -3, z: 0.3 },
  { kind: "pitcher", x: -1.8, z: -0.2 },
  { kind: "batter", x: -0.5, z: 0.4, spec: bats },
  { kind: "umpire_base", x: 0.8, z: -0.4, spec: { kind: "umpire", look: null, glove: "none" } },
  { kind: "on_deck", x: 2, z: 0.3, spec: bats },
  { kind: "infielder", x: 3.2, z: -0.3 },
  { kind: "runner", x: 4.3, z: 0.2, spec: bats },
];

const frames = mkdtempSync(path.join(tmpdir(), "idle-"));
const { page, close } = await openModels();
try {
  for (let i = 0; i < count; i += 1) {
    const image = await page.evaluate(
      ([cast, t, w, h, until]) => {
        const actors = cast.map(({ kind, spec, x, z }, n) => {
          const id = `idler-${n}`;
          const plan = window.models.planIdle(kind, id, 0, until);
          const entry = plan.find((e) => t < e.t1) ?? plan[plan.length - 1];
          const params = { side: "R", style: entry.style };
          const local = t - entry.t0 + entry.offset;
          return { motion: entry.motion, t: local, params, id, spec, x, z };
        });
        const shot = { actors, from: [0, 1.9, 13], to: [0, 0.95, 0], fov: 13.5 };
        return window.models.frame(shot, w, h);
      },
      [CAST, i / fps, width, height, count / fps + 20],
    );
    const file = path.join(frames, `${String(i).padStart(4, "0")}.jpg`);
    writeFileSync(file, Buffer.from(image.split(",")[1], "base64"));
  }
} finally {
  await close();
}
execFileSync("ffmpeg", [
  ...["-y", "-loglevel", "error", "-framerate", String(fps), "-i", path.join(frames, "%04d.jpg")],
  ...["-c:v", "libx264", "-crf", "20", "-pix_fmt", "yuv420p", "-movflags", "+faststart"],
  values.out,
]);
