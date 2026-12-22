#!/usr/bin/env node
/**
 * Frames of planned plays in the real ballpark.
 *
 *   node scripts/broadcast/motion/play/shoot.mjs --scripts plays.json --out /tmp/play --play 11 \
 *     --from 8 --to 12.5 --fps 30 [--close batter,25,6,1.5,0.95,22] [--size 960x540]
 *
 * `plays.json` is an array of `PlayScript`. `--close` is role, degrees from the way they face,
 * metres, lens height, target height and field of view; without it the broadcast's cameras film.
 * `--eye x,y,z,x,y,z,fov` films from one spot toward another instead, as somebody in the stands sees it.
 * `--sound file.webm` also records the stadium at normal speed; `--fps 0` records only that.
 * Runs on software rendering when no GPU is present, so it is slow and says nothing about speed.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

import { openPage } from "../models/open.mjs";

const text = (value) => ({ type: "string", default: value });
const { values } = parseArgs({
  options: {
    scripts: { type: "string" },
    out: text("motion-play"),
    play: text("1"),
    from: text("0"),
    to: text("1"),
    fps: text("2"),
    close: { type: "string" },
    eye: { type: "string" },
    size: text("960x540"),
    quality: text("medium"),
    sound: { type: "string" },
  },
});
const plays = JSON.parse(readFileSync(values.scripts, "utf8"));
const script = plays.find(({ event }) => event.seq === Number(values.play));
if (!script) throw new Error(`No play ${values.play}`);
const [width, height] = values.size.split("x").map(Number);
const [role, angle, metres, lens, aim, fov] = values.close?.split(",") ?? [];
const eye = values.eye?.split(",").map(Number);
const close = eye
  ? { eye: eye.slice(0, 3), target: eye.slice(3, 6), fov: eye[6] }
  : role
    ? {
        role,
        angle: Number(angle),
        metres: Number(metres),
        height: Number(lens),
        aim: Number(aim),
        fov: Number(fov),
      }
    : null;

mkdirSync(values.out, { recursive: true });
const here = path.dirname(fileURLToPath(import.meta.url));
const { page, close: shut } = await openPage(here, "plays");
try {
  await page.setViewportSize({ width, height });
  await page.evaluate(
    ([first, quality, w, h]) => window.plays.open(first, quality, w, h),
    [script, values.quality, width, height],
  );
  await page.evaluate((all) => void (window.script = all), script);
  const [from, to, fps] = [values.from, values.to, values.fps].map(Number);
  if (values.sound) {
    const sound = await page.evaluate(
      ([a, b]) => window.plays.sound(window.script, a, b),
      [from, to],
    );
    writeFileSync(values.sound, Buffer.from(sound, "base64"));
  }
  // Fans who were already on their feet still are.
  await page.evaluate(([t]) => window.plays.hear(window.script, t - 8, t - 0.01), [from]);
  const count = fps ? Math.round((to - from) * fps) + 1 : 0;
  for (let i = 0; i < count; i += 1) {
    const image = await page.evaluate(
      ([t, dt, shot]) => window.plays.frame(window.script, t, dt, shot),
      [from + i / fps, 1 / fps, close],
    );
    const file = path.join(values.out, `${String(i).padStart(4, "0")}.jpg`);
    writeFileSync(file, Buffer.from(image.split(",")[1], "base64"));
  }
  console.log(`${count} frames in ${values.out}`);
} finally {
  await shut();
}
