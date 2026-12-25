/**
 * Takes the photo booth's pictures and puts them side by side with those of an older version.
 *
 *   node scripts/broadcast/booth/shoot.mjs        (compares with where the branch left origin/master)
 *   node scripts/broadcast/booth/shoot.mjs --before HEAD --out /tmp/booth batter hands
 *
 * Writes photo-booth.jpg and result.json into --out. Exits with 1 only if a picture is blank or
 * something did not load; a different look is for a person to judge. Both versions are drawn on the
 * same machine, because two machines never draw quite the same picture.
 */
import { publicFiles } from "@blipit/scene3d/publicFiles";
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  realpathSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { createServer } from "vite";

import { problemsOf, stateOf } from "./report.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../..");
const { values: options, positionals: wanted } = parseArgs({
  allowPositionals: true,
  options: {
    before: { type: "string" },
    out: { type: "string", default: path.join(tmpdir(), "photo-booth") },
  },
});

const git = (...args) => execFileSync("git", args, { cwd: repo, maxBuffer: 1024 ** 3 });

/** The files of an older version, in a folder of their own. */
const unpack = (version) => {
  const archive = git("archive", version, "src", "public", "packages", "tsconfig.json");
  const folder = realpathSync(mkdtempSync(path.join(tmpdir(), "booth-before-")));
  execFileSync("tar", ["-x", "-C", folder], { input: archive });
  symlinkSync(path.join(repo, "node_modules"), path.join(folder, "node_modules"), "dir");
  return folder;
};

/** A logged message without the game's colors, and of a shader's long complaint only the reason. */
const oneLine = (text) => {
  const lines = text.replace(/%c|(background|color):.*?font-(size|weight):\w+/g, "").split("\n");
  const reason = lines.find((line) => line.startsWith("ERROR:"));
  return [lines[0], reason].filter(Boolean).join(" ").replace(/\s+/g, " ").trim().slice(0, 300);
};

/** Draws every picture with the 3D code found in `folder`. */
const shootAll = async (browser, folder, label) => {
  const scene = path.join(folder, "packages/scene3d");
  // Older versions had the same folders inside the app.
  const moved = existsSync(path.join(scene, "src/motion"));
  const server = await createServer({
    configFile: false,
    root: here,
    // Without this a missing file is answered with the page itself.
    appType: "mpa",
    publicDir: path.join(folder, "public"),
    plugins: moved ? [publicFiles(path.join(scene, "public"))] : [],
    logLevel: "error",
    cacheDir: path.join(repo, `node_modules/.vite-booth-${label}`),
    resolve: {
      alias: {
        // node_modules links to the current packages, so an older version needs its own.
        "@blipit/league": path.join(folder, "packages/league/src"),
        "@blipit/scene3d": path.join(
          folder,
          moved ? "packages/scene3d/src" : "packages/broadcast/src",
        ),
        "@storage": path.join(folder, "src/storage"),
        "@feat": path.join(folder, "src/features"),
        "@shared": path.join(folder, "src/shared"),
      },
    },
    server: { port: 0, hmr: false, watch: null, fs: { allow: [repo, folder] } },
  });
  const errors = [];
  const images = new Set();
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } });
  try {
    await server.listen();
    page.on("pageerror", (error) => errors.push(`Page error: ${error.message.slice(0, 300)}`));
    // three.js only logs a shader that doesn't compile, and the game a face it can't read.
    page.on("console", (message) => {
      const text = message.text();
      if (message.type() === "error" || text.includes("did not load")) errors.push(oneLine(text));
    });
    page.on("response", (response) => {
      if (/\.(webp|png|jpe?g)$/.test(new URL(response.url()).pathname)) images.add(response.url());
      if (response.status() >= 400)
        errors.push(`${new URL(response.url()).pathname} did not load (${response.status()})`);
    });
    const pictures = {};
    try {
      await page.goto(server.resolvedUrls.local[0], { waitUntil: "commit" });
      await page.waitForFunction(() => window.booth, undefined, { timeout: 60_000 });
      const titles = await page.evaluate(() => window.booth.titles);
      for (const name of wanted)
        if (!(name in titles)) throw new Error(`No picture called ${name}`);
      await page.evaluate(() => window.booth.open());
      for (const [name, title] of Object.entries(titles)) {
        if (wanted.length > 0 && !wanted.includes(name)) continue;
        const start = performance.now();
        const shot = await page
          .evaluate((n) => window.booth.shoot(n), name)
          .catch((error) => ({ image: null, problem: error.message.split("\n")[0] }));
        pictures[name] = { title, ...shot };
        console.log(`${label}: ${name}, ${Math.round(performance.now() - start)} ms`);
      }
      // The game paints a plain surface in place of a photo it can't read, and says nothing.
      errors.push(...(await page.evaluate(findUnreadable, [...images])));
    } catch (error) {
      errors.push(error.message.split("\n")[0]);
    }
    return { pictures, errors: [...new Set(errors)] };
  } finally {
    await page.close();
    await server.close();
  }
};

/** Runs in the page: the pictures among these addresses that are damaged. */
const findUnreadable = async (addresses) => {
  const checks = addresses.map(async (address) => {
    const image = new Image();
    image.src = address;
    const readable = await image.decode().then(
      () => true,
      () => false,
    );
    return readable ? [] : [`${new URL(address).pathname} can't be read`];
  });
  return (await Promise.all(checks)).flat();
};

/** Runs in the page: marks what changed and counts it. */
const compare = async ([before, after]) => {
  const read = async (url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    const canvas = document.createElement("canvas");
    [canvas.width, canvas.height] = [image.width, image.height];
    const paper = canvas.getContext("2d");
    paper.drawImage(image, 0, 0);
    return { canvas, paper, pixels: paper.getImageData(0, 0, image.width, image.height) };
  };
  const [a, b] = [await read(before), await read(after)];
  // Low, since a slightly different light on everything is a change too. The same code gives 0.
  const LEAST = 2;
  let changed = 0;
  for (let i = 0; i < b.pixels.data.length; i += 4) {
    const [r, g, blue] = b.pixels.data.subarray(i, i + 3);
    const off = Math.max(
      Math.abs(a.pixels.data[i] - r),
      Math.abs(a.pixels.data[i + 1] - g),
      Math.abs(a.pixels.data[i + 2] - blue),
    );
    const grey = 200 + (r + g + blue) / 14;
    const mark = off > LEAST ? [220, 0, 90] : [grey, grey, grey];
    if (off > LEAST) changed++;
    b.pixels.data.set(mark, i);
  }
  b.paper.putImageData(b.pixels, 0, 0);
  return {
    changed,
    share: changed / (a.canvas.width * a.canvas.height),
    map: b.canvas.toDataURL(),
  };
};

/** One long picture: before, after and what changed, with the unchanged ones named at the end. */
const drawSheet = async (page, pictures, file) => {
  const shown = pictures.filter((picture) => stateOf(picture) !== "same");
  const same = pictures.filter((picture) => stateOf(picture) === "same");
  await page.setContent(`<style>
    body { margin: 0; padding: 24px; width: 2928px; background: #1c2127; color: #fff; font: 28px sans-serif }
    section { display: grid; grid-template-columns: repeat(3, 960px); gap: 8px 24px; margin-bottom: 40px }
    h2 { grid-column: 1 / -1; margin: 0; font-size: 36px }
    img, .none { width: 960px; height: 540px; background: #333 }
  </style><main></main>`);
  await page.evaluate(
    ([shown, same]) => {
      const main = document.querySelector("main");
      const add = (parent, tag, text = "") =>
        parent.appendChild(Object.assign(document.createElement(tag), { textContent: text }));
      for (const { title, share, problem, before, after, map } of shown) {
        const row = add(main, "section");
        const note = problem ?? (before ? `${(share * 100).toFixed(2)}% changed` : "new");
        add(row, "h2", `${title} (${note})`);
        for (const label of ["Before", "After", "What changed"]) add(row, "div", label);
        for (const image of [before, after, map]) {
          if (image) add(row, "img").src = image;
          else add(row, "div", "No picture").className = "none";
        }
      }
      if (same.length > 0) add(main, "p", `Same as before: ${same.join(", ")}`);
    },
    [shown, same.map(({ title }) => title)],
  );
  await page.waitForFunction(() => [...document.images].every((image) => image.complete));
  await page.screenshot({ path: file, fullPage: true, type: "jpeg", quality: 88 });
};

const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
let older = null;
try {
  const base = options.before ?? git("merge-base", "HEAD", "origin/master").toString().trim();
  older = unpack(base);
  // One after the other: drawing takes every core, so both at once is no faster.
  const before = await shootAll(browser, older, "before");
  const after = await shootAll(browser, repo, "after");
  // An older version may lack what a new picture needs. That is worth knowing, but not a failure.
  const beforeErrors = problemsOf(
    Object.values(before.pictures).map((shot) => ({ ...shot, after: shot.image })),
    before.errors,
  );
  beforeErrors.forEach((error) => console.log(`before: ${error}`));
  const page = await browser.newPage({ viewport: { width: 2976, height: 1200 } });
  const pictures = [];
  for (const [name, { title, image, problem }] of Object.entries(after.pictures)) {
    const old = before.pictures[name]?.image ?? null;
    const difference =
      old && image ? await page.evaluate(compare, [old, image]) : { changed: 0, share: 0 };
    pictures.push({ name, title, problem, before: old, after: image, ...difference });
  }
  mkdirSync(options.out, { recursive: true });
  await drawSheet(page, pictures, path.join(options.out, "photo-booth.jpg"));
  const slim = pictures.map(({ map: _, ...picture }) => ({
    ...picture,
    before: picture.before && "drawn",
    after: picture.after && "drawn",
  }));
  writeFileSync(
    path.join(options.out, "result.json"),
    JSON.stringify({ pictures: slim, errors: after.errors, beforeErrors }, null, 2),
  );
  for (const picture of pictures)
    console.log(`${picture.title}: ${stateOf(picture)}, ${picture.changed} pixels`);
  const problems = problemsOf(pictures, after.errors);
  problems.forEach((problem) => console.error(problem));
  console.log(path.join(options.out, "photo-booth.jpg"));
  if (problems.length > 0) process.exitCode = 1;
} finally {
  await browser.close();
  if (older) rmSync(older, { recursive: true, force: true });
}
