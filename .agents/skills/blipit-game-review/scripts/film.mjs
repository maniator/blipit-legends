#!/usr/bin/env node
/**
 * Films chosen plays of a real 3D game as contact sheets: many small frames, a fraction of a second
 * apart, so that movement can be judged on a machine without a graphics card.
 *
 *   yarn vite --port 5199 --host 127.0.0.1          (3D's hook exists only in the dev server)
 *   node .agents/skills/blipit-game-review/scripts/film.mjs --plays homerun,steal,strikeout
 *
 * Frames are drawn by stepping the broadcast's own clock. They show what the cameras show, without
 * the graphics on top (use play.mjs for those), and say nothing about speed or sound. The ballpark's
 * scoreboard shows the latest inning found, not the inning of the play, so don't judge it here.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { parseArgs } from "node:util";

const USAGE = `Options:
  --url      dev server (default http://127.0.0.1:5199)
  --out      folder for the sheets (default game-review-film)
  --plays    comma list of results or kinds, or play numbers from plays.txt
             (default homerun,double,single,ground_out,fly_out,strikeout,walk,steal)
  --each     how many of each result (default 1)
  --shape    wide | upright (default wide)
  --close    follow one person up close: batter, P, C, SS, runner_1 ...
  --from --to  seconds within the play (default: all of it); --from result starts just before the result
  --fps      frames per second of play (default 2; use 10 or more to judge feet and hands)
  --time     day | sunset | night (default day)
  --quality  low | medium | high | ultra (default medium)
  --innings  how much of the game to search (default 9)
  --seed     (default review-1)`;

const text = (value) => ({ type: "string", default: value });
const { values: opts } = parseArgs({
  options: {
    url: text("http://127.0.0.1:5199"),
    out: text("game-review-film"),
    plays: text("homerun,double,single,ground_out,fly_out,strikeout,walk,steal"),
    each: text("1"),
    shape: text("wide"),
    from: text("0"),
    to: { type: "string" },
    fps: text("2"),
    close: { type: "string" },
    time: text("day"),
    quality: text("medium"),
    innings: text("9"),
    seed: text("review-1"),
    help: { type: "boolean", default: false },
  },
});
if (opts.help) {
  console.log(USAGE);
  process.exit(0);
}
const SHAPES = { wide: [640, 360, 4], upright: [360, 450, 6] };
const [width, height, columns] = SHAPES[opts.shape] ?? SHAPES.wide;
const MAX_FRAMES = 72;
/** More than this on one sheet and the frames are too small to judge. */
const FRAMES_PER_SHEET = 24;
const wanted = opts.plays.split(",").map((name) => name.trim());

const { chromium } = createRequire("/")("playwright");
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
page.on("pageerror", (error) => console.log("Page error:", error.message.slice(0, 300)));
await page.addInitScript(
  ([quality, timeOfDay]) => {
    localStorage.setItem("_e2eNoInningPause", "1");
    localStorage.setItem("speed", "150");
    localStorage.setItem("alertVolume", "0");
    localStorage.setItem("gameView", JSON.stringify("broadcast"));
    localStorage.setItem("broadcastSettings", JSON.stringify({ quality, timeOfDay }));
  },
  [opts.quality, opts.time],
);
await page.goto(`${opts.url}/exhibition/new`);
await page.getByTestId("seed-input").fill(opts.seed);
await page.getByTestId("play-ball-button").click({ timeout: 60_000 });
await page.waitForFunction(() => Boolean(window.broadcastDebug), null, { timeout: 180_000 });

// Take over the clock: the page asks for frames, but only this script moves time or draws.
await page.evaluate(() => {
  const { director, scene } = window.broadcastDebug;
  window.film = {
    director,
    scene,
    advance: director.advance.bind(director),
    draw: scene.render.bind(scene),
    prepare: scene.prepare?.bind(scene),
    resize: scene.resize.bind(scene),
    plays: [],
  };
  director.advance = () => {};
  scene.render = () => {};
  scene.measure = () => {};
  scene.prepare = () => false;
  scene.resize = () => {};
});

const isResult = wanted.filter((name) => !/^\d+$/.test(name));
const isNumber = wanted.filter((name) => /^\d+$/.test(name)).map(Number);
const summary = await page.evaluate(
  async ([innings, results, numbers, each]) => {
    const { film } = window;
    const nameOf = ({ event }) => event.result ?? event.kind;
    const enough = () =>
      results.every((r) => film.plays.filter((p) => nameOf(p) === r).length >= each) &&
      numbers.every((n) => film.plays.length > n);
    let quietSince = performance.now();
    while (performance.now() - quietSince < 20_000 && !enough()) {
      const frame = film.director.frame();
      if (frame && !film.plays.includes(frame.script)) {
        film.plays.push(frame.script);
        quietSince = performance.now();
        if (frame.script.event.inning > innings) break;
      }
      film.advance(4.9);
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
    return film.plays.map((play, index) => ({
      index,
      name: nameOf(play),
      inning: play.event.inning,
      duration: play.duration,
      revealAt: play.revealAt,
      shots: play.shots.map((shot) => `${shot.t.toFixed(1)}s ${shot.kind}`).join(", "),
    }));
  },
  [Number(opts.innings), isResult, isNumber, Number(opts.each)],
);

mkdirSync(opts.out, { recursive: true });
writeFileSync(
  path.join(opts.out, "plays.txt"),
  `${summary
    .map(
      (p) =>
        `${p.index} inning ${p.inning} ${p.name}, ${p.duration.toFixed(1)} s, ` +
        `result known at ${p.revealAt.toFixed(1)} s | ${p.shots}`,
    )
    .join("\n")}\n`,
);
console.log(`Watched ${summary.length} plays, listed in ${path.join(opts.out, "plays.txt")}`);

const chosen = [
  ...isNumber.map((index) => summary[index]).filter(Boolean),
  ...isResult.flatMap((name) => summary.filter((p) => p.name === name).slice(0, Number(opts.each))),
];
for (const name of isResult)
  if (!summary.some((p) => p.name === name))
    console.log(`No ${name} in this game; try a new --seed`);

for (const play of chosen) {
  const from = opts.from === "result" ? Math.max(0, play.revealAt - 1) : Number(opts.from);
  const to = Math.min(Number(opts.to ?? play.duration), play.duration);
  const asked = Math.max(1, Math.round((to - from) * Number(opts.fps)) + 1);
  const frames = Math.min(MAX_FRAMES, asked);
  const step = frames > 1 ? (to - from) / (frames - 1) : 0;
  if (asked > frames)
    console.log(
      `Play ${play.index}: ${asked} frames asked, ${frames} drawn; use a shorter --from --to`,
    );
  const name = `${String(play.index).padStart(3, "0")}-${play.name}${opts.close ? `-${opts.close}` : ""}`;
  for (let first = 0; first < frames; first += FRAMES_PER_SHEET) {
    const count = Math.min(FRAMES_PER_SHEET, frames - first);
    const sheet = await page.evaluate(filmSheet, {
      index: play.index,
      from: from + first * step,
      step,
      frames: count,
      width,
      height,
      columns: Math.min(columns, count),
      close: opts.close ?? null,
    });
    const part = frames > FRAMES_PER_SHEET ? `-${first / FRAMES_PER_SHEET + 1}` : "";
    const file = path.join(opts.out, `${name}${part}.jpg`);
    writeFileSync(file, Buffer.from(sheet.split(",")[1], "base64"));
    console.log(`${file}: ${count} frames, ${step.toFixed(2)} s apart`);
  }
}
await browser.close();

/** Runs in the page. Draws the frames of one play side by side and returns a JPEG. */
async function filmSheet({ index, from, step, frames, width, height, columns, close }) {
  const { scene, draw, prepare, resize, plays } = window.film;
  const { renderer, camera, rig } = scene;
  const script = plays[index];
  const view = (time) => ({ script, time, replaying: false });
  // The scene takes its new size with the next picture, and sets the camera and finish to match.
  resize(width, height);
  for (let tries = 0; tries < 200 && prepare?.(script); tries++);

  const directed = rig.update;
  if (close) {
    const { sampleRoot } = await import("/features/broadcast/timeline/sampling.ts");
    const person = script.actors.find((actor) => actor.role === close);
    if (!person) throw new Error(`No ${close} in play ${index}`);
    rig.update = ({ time }) => {
      const { at, yaw } = sampleRoot(person, time);
      const angle = yaw + 0.6;
      camera.position.set(at[0] + Math.sin(angle) * 6, 1.5, at[1] + Math.cos(angle) * 6);
      camera.lookAt(at[0], 0.95, at[1]);
      camera.fov = 24;
      camera.updateProjectionMatrix();
    };
  } else {
    // Let the camera operator settle before the first frame is kept.
    for (let t = Math.max(0, from - 1); t < from; t += 0.1) rig.update(view(t), "auto", 0.1);
  }

  const sheet = document.createElement("canvas");
  sheet.width = columns * width;
  sheet.height = Math.ceil(frames / columns) * height;
  const paper = sheet.getContext("2d");
  paper.font = "bold 18px sans-serif";
  try {
    for (let k = 0; k < frames; k++) {
      const time = from + k * step;
      draw(view(time), "auto", step || 0.1);
      const x = (k % columns) * width;
      const y = Math.floor(k / columns) * height;
      paper.drawImage(renderer.domElement, x, y, width, height);
      const label = `${time.toFixed(2)} s`;
      paper.fillStyle = "#000";
      paper.fillRect(x, y, 84, 26);
      paper.fillStyle = time >= script.revealAt ? "#7dff9b" : "#fff";
      paper.fillText(label, x + 8, y + 19);
    }
  } finally {
    rig.update = directed;
  }
  return sheet.toDataURL("image/jpeg", 0.88);
}
