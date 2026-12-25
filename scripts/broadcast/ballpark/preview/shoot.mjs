/**
 * Screenshots of the ballpark from broadcast camera positions.
 *
 *   node scripts/broadcast/ballpark/preview/shoot.mjs --out /tmp/park --time day --quality high pitch wide
 *
 * Runs on software rendering when no GPU is present, so its timings say nothing about real devices.
 */
import { publicFiles } from "@blipit/scene3d/publicFiles";
import { chromium } from "@playwright/test";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { createServer } from "vite";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../..");

const VIEWS = {
  pitch: { from: [6, 9, -125], to: [0, 1.4, 0], fov: 9 },
  plate: { from: [0, 3.4, 13], to: [0, 1.2, -18], fov: 32 },
  high: { from: [0, 21.5, 44], to: [0, 0, -52], fov: 44 },
  wide: { from: [34, 40, 72], to: [-8, 2, -52], fov: 52 },
  aerial: { from: [150, 120, 150], to: [0, 0, -45], fov: 45 },
  center: { from: [0, 16, -128], to: [0, 6, 20], fov: 55 },
  dugout: { from: [9, 1.8, -8], to: [23, 1.2, 3], fov: 40 },
  crowd: { from: [4, 3.2, 8], to: [9, 3.6, 24], fov: 24 },
  stand: { from: [1.5, 4.6, 2], to: [7, 4.4, 24], fov: 26 },
  close: { from: [3, 2.4, 14.5], to: [5.5, 3.1, 21.5], fov: 22 },
  faces: { from: [4.3, 2.9, 16.4], to: [5.2, 2.7, 20], fov: 24 },
  phone: { from: [6, 9, -125], to: [0, 2.6, 0], fov: 12 },
  second: { from: [1, 2.2, -16], to: [-8, 1.6, -45], fov: 34 },
  portrait: { from: [4.75, 2.55, 18.2], to: [5.1, 2.35, 20], fov: 20 },
  mound: { from: [5, 1.4, -10], to: [0, 0.7, -18.4], fov: 30 },
  outfield: { from: [-6, 5, -20], to: [20, 6, -120], fov: 40 },
  board: { from: [10, 4, 0], to: [-40, 12, -125], fov: 26 },
  batter: { from: [-4, 1.5, -7], to: [-0.6, 0.9, 0], fov: 26 },
};

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: "string", default: "/tmp/ballpark" },
    time: { type: "string", default: "day" },
    quality: { type: "string", default: "high" },
    identity: { type: "string", default: "Oakmont Badgers" },
    size: { type: "string", default: "1280x720" },
    at: { type: "string", default: "10" },
    react: { type: "string" },
    film: { type: "string" },
    part: { type: "string", default: "1/1" },
    fps: { type: "string", default: "24" },
    weigh: { type: "boolean", default: false },
  },
});

const [w, h] = values.size.split("x");
const server = await createServer({
  configFile: false,
  root: here,
  publicDir: path.join(repo, "public"),
  plugins: [publicFiles()],
  logLevel: "warn",
  cacheDir: path.join(repo, "node_modules/.vite-ballpark"),
  resolve: {
    alias: {
      "@storage": path.join(repo, "src/storage"),
      "@feat": path.join(repo, "src/features"),
      "@shared": path.join(repo, "src/shared"),
    },
  },
  server: { port: 0, hmr: false, watch: null, fs: { allow: [repo] } },
});
await server.listen();
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH ?? "/opt/pw-browsers/chromium",
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"],
});
try {
  const page = await browser.newPage({ viewport: { width: Number(w), height: Number(h) } });
  page.on(
    "console",
    (m) => ["error", "warning"].includes(m.type()) && console.log(m.text().slice(0, 1500)),
  );
  page.on("pageerror", (e) => console.log("PAGE", e.stack));
  await page.goto(`${server.resolvedUrls.local[0]}?w=${w}&h=${h}${values.film ? "&empty" : ""}`);
  await page.waitForFunction(() => window.preview, undefined, { timeout: 60000 });
  const ready = await page.evaluate(
    ([q, t, i]) => window.preview.open(q, t, i),
    [values.quality, values.time, values.identity],
  );
  console.log(`built in ${Math.round(ready)} ms`);
  mkdirSync(values.out, { recursive: true });
  const reactions = values.react
    ? values.react.split(",").map((r) => {
        const [kind, at, intensity, favors] = r.split(":");
        return {
          kind,
          at: Number(at),
          intensity: Number(intensity ?? 1),
          favors: favors ? Number(favors) : null,
        };
      })
    : undefined;
  const time = Number(values.at);
  // --film shots.json saves numbered frames. Each shot eases from one view to another:
  // [{ "from": "high", "to": "plate", "seconds": 4 }]. --part 2/3 renders the second third.
  if (values.film) {
    const shots = JSON.parse(readFileSync(values.film, "utf8"));
    const fps = Number(values.fps);
    const mix = (p, q, t) =>
      Array.isArray(p) ? p.map((v, i) => mix(v, q[i], t)) : p + (q - p) * t;
    const frames = [];
    for (const { from, to = from, seconds } of shots) {
      const [a, b] = [from, to].map((v) => (typeof v === "string" ? VIEWS[v] : v));
      const total = Math.round(seconds * fps);
      for (let i = 0; i < total; i++) {
        const t = i / Math.max(1, total - 1);
        const ease = t * t * (3 - 2 * t);
        frames.push({
          from: mix(a.from, b.from, ease),
          to: mix(a.to, b.to, ease),
          fov: mix(a.fov, b.fov, ease),
          time: time + frames.length / fps,
          reactions,
        });
      }
    }
    const [part, parts] = values.part.split("/").map(Number);
    const first = Math.floor((frames.length * (part - 1)) / parts);
    const last = Math.floor((frames.length * part) / parts);
    for (let i = first; i < last; i++) {
      const image = await page.evaluate((f) => {
        window.preview.frame(f);
        return document.querySelector("canvas").toDataURL("image/jpeg", 0.92);
      }, frames[i]);
      const file = path.join(values.out, `${String(i).padStart(4, "0")}.jpg`);
      writeFileSync(file, Buffer.from(image.split(",")[1], "base64"));
    }
    console.log(`frames ${first} to ${last - 1} of ${frames.length}`);
  }
  const wanted = positionals.length ? positionals : Object.keys(VIEWS);
  for (const name of values.film ? [] : wanted) {
    const stats = await page.evaluate((f) => window.preview.frame(f), {
      ...VIEWS[name],
      time,
      reactions,
    });
    const image = await page.evaluate(() =>
      document.querySelector("canvas").toDataURL("image/jpeg", 0.92),
    );
    const file = path.join(values.out, `${name}-${values.time}-${values.quality}.jpg`);
    writeFileSync(file, Buffer.from(image.split(",")[1], "base64"));
    console.log(file, JSON.stringify(stats));
    if (values.weigh) {
      console.log((await page.evaluate(() => window.preview.heaviest())).join("\n"));
    }
  }
  console.log("after dispose", JSON.stringify(await page.evaluate(() => window.preview.close())));
} finally {
  await browser.close();
  await server.close();
}
