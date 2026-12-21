#!/usr/bin/env node
/**
 * Render motion contact sheets with a plain figure.
 *
 *   node scripts/broadcast/motion/contact-sheet.mjs --out /tmp/sheets pitch_windup bat_swing
 *
 * Options: --views front,left  --frames 8  --from 0.3  --to 0.8  --side L  --style 0.2
 *          --target x,y,z  --span 2.6  --cell 220x260  --fixed  --speed 7
 * Markers are always included among the frames. Software rendering only shows shapes, not speed.
 */
import { build } from "esbuild";
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const { chromium } = require("playwright");

const here = path.dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const options = { views: "front,left,right", frames: "8", side: "R", span: "2.4", cell: "210x230" };
const motions = [];
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === "--fixed") options.fixed = true;
  else if (args[i].startsWith("--")) options[args[i].slice(2)] = args[(i += 1)];
  else motions.push(args[i]);
}
const out = options.out ?? "motion-sheets";
mkdirSync(out, { recursive: true });

const bundle = await build({
  entryPoints: [path.join(here, "viewer.ts")],
  bundle: true,
  write: false,
  format: "iife",
  globalName: "viewer",
  tsconfig: path.join(here, "../../../tsconfig.json"),
});
const browser = await chromium.launch(
  // A preinstalled browser may differ from the pinned Playwright build.
  process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {},
);
const page = await browser.newPage();
page.on("pageerror", (error) => console.error(error.message));
await page.setContent("<body></body>");
await page.addScriptTag({ content: bundle.outputFiles[0].text });

for (const motion of motions) {
  const info = await page.evaluate((name) => window.viewer.infoOf(name), motion);
  const from = Number(options.from ?? 0);
  const to = Number(options.to ?? info.duration * (info.loop ? 0.875 : 1));
  const count = Number(options.frames);
  const times = new Set(
    Array.from({ length: count }, (_, i) => from + ((to - from) * i) / Math.max(1, count - 1)),
  );
  for (const at of Object.values(info.markers)) if (at >= from && at <= to) times.add(at);
  const number = (value) => value.split(",").map(Number);
  const image = await page.evaluate((sheet) => window.viewer.renderSheet(sheet), {
    motion,
    params: {
      side: options.side,
      ...(options.style ? { style: Number(options.style) } : {}),
      ...(options.speed ? { speed: Number(options.speed) } : {}),
      ...(options.target ? { target: number(options.target) } : {}),
    },
    times: [...times].sort((a, b) => a - b),
    views: options.views.split(","),
    span: Number(options.span),
    cell: options.cell.split("x").map(Number),
    follow: !options.fixed,
    glove: !/^(bat_|slide|runner|umpire|walk|jog|run|celebrate|dejected|stand|sit|high)/.test(
      motion,
    ),
  });
  const file = path.join(out, `${motion}${options.side === "L" ? "_L" : ""}.jpg`);
  writeFileSync(file, Buffer.from(image.split(",")[1], "base64"));
  console.log(file);
}
await browser.close();
