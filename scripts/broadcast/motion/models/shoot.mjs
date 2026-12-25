#!/usr/bin/env node
/**
 * Contact sheets of movements on the broadcast's own player models.
 *
 *   node scripts/broadcast/motion/models/shoot.mjs --out /tmp/models run stand
 *
 * Options: --frames 8  --from 0.3  --to 0.8  --views front,left  --styles 0,0.5,1  --side L
 *          --aims 1:1,-1:0 (swings: pull:loft)
 *          --follow (the camera stays beside the hips: slides and dives)
 *          --speed 7  --span 2.3  --middle 1.2  --cell 230x300  --columns 8
 */
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";

import { openModels } from "./open.mjs";

const text = (value) => ({ type: "string", default: value });
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: text("motion-models"),
    frames: text("8"),
    from: { type: "string" },
    to: { type: "string" },
    views: text("front,left"),
    styles: text("0.5"),
    side: text("R"),
    aims: text(""),
    speed: { type: "string" },
    span: text("2.3"),
    middle: { type: "string" },
    follow: { type: "boolean", default: false },
    cell: text("230x300"),
    columns: { type: "string" },
  },
});
const ANGLES = { front: 0, left: 90, right: -90, back: 180, quarter: 35, quarterRight: -35 };
const list = (value) => value.split(",");
const [w, h] = values.cell.split("x").map(Number);
const span = Number(values.span);
const count = Number(values.frames);
const kitOf = (motion) => {
  if (motion.startsWith("umpire")) return { kind: "umpire", look: null, glove: "none" };
  if (motion.startsWith("bat_")) return { head: "helmet", glove: "none" };
  if (motion.startsWith("catcher")) return { head: "mask", glove: "mitt", catcherGear: true };
  if (motion.startsWith("coach")) return { kind: "coach", glove: "none" };
  if (/^(slide|runner)/.test(motion)) return { head: "helmet", glove: "none" };
  return {};
};

mkdirSync(values.out, { recursive: true });
const { page, close } = await openModels();
try {
  for (const motion of positionals) {
    const info = await page.evaluate((name) => window.models.infoOf(name), motion);
    const from = Number(values.from ?? 0);
    const to = Number(values.to ?? info.duration * (info.loop ? 1 - 1 / count : 1));
    const shots = [];
    const looks = list(values.styles).flatMap((style) =>
      list(values.aims).map((aim) => ({ style: Number(style), aim })),
    );
    for (const { style, aim } of looks) {
      const [pull, loft] = aim.split(":").map(Number);
      for (const view of list(values.views)) {
        for (let i = 0; i < count; i += 1) {
          const t = from + ((to - from) * i) / Math.max(1, count - 1);
          const z = values.follow
            ? await page.evaluate(([name, at]) => window.models.hipsAt(name, at), [motion, t])
            : 0;
          const angle = (ANGLES[view] * Math.PI) / 180;
          const distance = 7;
          const fov = (2 * Math.atan(span / 2 / distance) * 180) / Math.PI;
          const middle = Number(values.middle ?? span / 2 - 0.15);
          shots.push({
            label: `${t.toFixed(2)} s, ${style} ${aim}`,
            shot: {
              actors: [
                {
                  motion,
                  t,
                  id: `player-${style}`,
                  spec: { ...kitOf(motion), throws: values.side },
                  params: {
                    style,
                    side: values.side,
                    ...(aim ? { aim: { pull, loft } } : {}),
                    ...(values.speed ? { speed: Number(values.speed) } : {}),
                  },
                },
              ],
              from: [Math.sin(angle) * distance, middle + 0.6, z + Math.cos(angle) * distance],
              to: [0, middle, z],
              fov,
            },
          });
        }
      }
    }
    const image = await page.evaluate(
      ([all, columns, cellW, cellH]) => window.models.sheet(all, columns, cellW, cellH),
      [shots, Number(values.columns ?? count), w, h],
    );
    const file = path.join(values.out, `${motion}${values.side === "L" ? "_L" : ""}.jpg`);
    writeFileSync(file, Buffer.from(image.split(",")[1], "base64"));
    console.log(file);
  }
} finally {
  await close();
}
