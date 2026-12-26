#!/usr/bin/env node
/**
 * Render the main movements to a video with a plain figure: natural speed, then slowed.
 *
 *   node scripts/broadcast/motion/preview-film.mjs out.mp4        (needs ffmpeg)
 */
import { spawn } from "node:child_process";
import { once } from "node:events";

import { openViewer } from "./open-viewer.mjs";

const FPS = 30;
const SIZE = [960, 540];
const field = { side: "R", style: 0.5 };
const shots = [
  {
    title: "Pitch from the windup",
    motions: ["pitch_windup"],
    glove: true,
    camera: [-0.9, 0.25, 0.55],
    zoom: 6.4,
  },
  {
    title: "Swing and run",
    motions: ["bat_swing", "bat_drop_run"],
    glove: false,
    camera: [0.35, 0.22, 1],
    zoom: 6.6,
  },
  {
    title: "Ground ball and throw",
    motions: ["field_ground", "field_throw"],
    glove: true,
    camera: [0.7, 0.3, 1],
    zoom: 6.4,
  },
  { title: "Diving stop", motions: ["field_dive"], glove: true, camera: [0.1, 0.35, 1], zoom: 6.6 },
  {
    title: "Steal: lead and break",
    motions: ["runner_lead", "runner_break"],
    glove: false,
    camera: [-0.35, 0.3, 1],
    zoom: 6.8,
  },
  {
    title: "Feet-first slide",
    motions: ["slide_feet"],
    glove: false,
    camera: [-1, 0.3, 0.45],
    zoom: 6,
  },
  {
    title: "Headfirst slide",
    motions: ["slide_head"],
    glove: false,
    camera: [-1, 0.3, 0.45],
    zoom: 6,
  },
];

const out = process.argv[2] ?? "motion-preview.mp4";
const { page, close } = await openViewer();
const encoder = spawn(
  "ffmpeg",
  `-y -loglevel error -f image2pipe -framerate ${FPS} -c:v mjpeg -i - -c:v libx264 -crf 20 -pix_fmt yuv420p -movflags +faststart`
    .split(" ")
    .concat(out),
  { stdio: ["pipe", "inherit", "inherit"] },
);
for (const shot of shots) {
  const duration = await page.evaluate(
    ([plan, size]) => {
      window.film = window.viewer.openFilm(plan, size);
      return window.film.duration;
    },
    [{ params: field, ...shot }, SIZE],
  );
  for (const [speed, note] of [
    [1, "Natural speed"],
    [0.3, "Slowed to 30%"],
  ]) {
    const count = Math.round((duration / speed) * FPS);
    for (let i = 0; i < count; i += 10) {
      const times = Array.from(
        { length: Math.min(10, count - i) },
        (_, k) => ((i + k) * speed) / FPS,
      );
      const images = await page.evaluate(
        ([list, text]) => list.map((t) => window.film.frame(t, text)),
        [times, note],
      );
      for (const image of images) encoder.stdin.write(Buffer.from(image.split(",")[1], "base64"));
    }
  }
  await page.evaluate(() => window.film.close());
}
encoder.stdin.end();
await once(encoder, "close");
await close();
