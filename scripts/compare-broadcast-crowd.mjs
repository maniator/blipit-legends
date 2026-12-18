// Renderer-only diagnostic. Run from a checkout with its normal dependencies installed.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const {
  values: { out, compact, measure, ez, buildOnly },
} = parseArgs({
  options: {
    out: { type: "string" },
    compact: { type: "boolean" },
    measure: { type: "boolean" },
    ez: { type: "boolean" },
    buildOnly: { type: "boolean" },
  },
});
const root = resolve("src/features/gameplay/broadcast");
const require = createRequire(resolve("package.json"));
const esbuild = createRequire(require.resolve("vite"))("esbuild");
const { chromium } = require("@playwright/test");
const folder = out ? resolve(out) : mkdtempSync(join(tmpdir(), "blipit-crowd-"));
if (out) mkdirSync(folder);
process.stdout.write(folder + "\n");
const save = (file, data) => writeFileSync(join(folder, file), data);
const settings = compact
  ? { width: 465, height: 375, quality: "medium" }
  : { width: 786, height: 491, quality: "high" };

// Only the optional comparison downloads packages. Pin content and never run installation hooks.
if (ez)
  for (const [name, version, sha] of [
    [
      "@three.ez/instanced-mesh",
      "0.3.16",
      "cTBK6I7mdzDku8U2VUZZQ24+260jgdSgbXw6kh4XReyeYFTATk0Jol0Y3EEeyMHLcj5pRjW8KFVN8kbUi9Juzg==",
    ],
    [
      "bvh.js",
      "0.0.13",
      "7jVxKGyyATOwEoqFvghXoStJXkkmqf7JIXYEG44eMtMXQoeCwZL2n1z5/kZogFKvCaN7XweS2TKnqdyDrd0DJA==",
    ],
  ]) {
    const filename = name.split("/").at(-1) + "-" + version + ".tgz";
    const res = await fetch("https://registry.npmjs.org/" + name + "/-/" + filename);
    if (!res.ok) throw Error(name + " download failed with " + res.status);
    const bytes = Buffer.from(await res.arrayBuffer());
    if (createHash("sha512").update(bytes).digest("base64") !== sha)
      throw Error(name + " checksum mismatch");
    const dest = join(folder, "node_modules", name);
    mkdirSync(dest, { recursive: true });
    execFileSync(
      process.platform === "win32" ? join(process.env.SystemRoot, "System32", "tar.exe") : "tar",
      ["-xzf", "-", "--strip-components", "1"],
      { input: bytes, cwd: dest, windowsHide: true },
    );
  }
const methods = ez ? ["baseline", "native", "linear", "bvh"] : ["baseline", "native"];
const bundles = new Map();
for (const method of methods) {
  const indirect = method === "linear" || method === "bvh";
  const build = await esbuild.build({
    entryPoints: [join(dirname(fileURLToPath(import.meta.url)), "crowd-comparison", "render.mjs")],
    write: false,
    bundle: true,
    minify: true,
    target: "es2022",
    platform: "browser",
    define: { "import.meta.env.BASE_URL": '"/"' },
    alias: {
      "production-broadcast": root,
      ...(indirect
        ? {
            "@three.ez/instanced-mesh": join(
              folder,
              "node_modules/@three.ez/instanced-mesh/build/index.js",
            ),
          }
        : {}),
    },
    nodePaths: [resolve("node_modules")],
    plugins: [
      {
        name: "isolate-renderers",
        setup(b) {
          if (method !== "native")
            b.onLoad({ filter: /[\\/]stadium[\\/]spectators[\\/]visibility\.ts$/ }, () => ({
              contents:
                "export function createSeatVisibility(){return {captureAttendance(){},setView(){}}}",
            }));
          if (!indirect)
            b.onLoad({ filter: /[\\/]three-ez\.mjs$/ }, () => ({
              contents: "export function install(){return ()=>{}}",
            }));
        },
      },
    ],
  });
  bundles.set(method, build.outputFiles[0].text);
}
if (bundles.get("native") === bundles.get("baseline")) throw Error("Native culler missing");
if (buildOnly) process.exit(0);

const order = measure
  ? ez
    ? [
        [0, 1, 3, 2],
        [1, 2, 0, 3],
        [2, 3, 1, 0],
        [3, 0, 2, 1],
      ]
    : [
        [0, 1],
        [1, 0],
        [1, 0],
        [0, 1],
      ]
  : [methods.map((_, i) => i)];
const args = ["--enable-gpu"];
if (process.platform === "win32") args.push("--use-angle=d3d11");
const browser = await chromium.launch({ channel: "chrome", headless: true, args });
const runs = [];
try {
  for (const [round, indices] of order.entries())
    for (const i of indices) {
      const method = methods[i];
      const page = await browser.newPage({ serviceWorkers: "block" });
      try {
        const failures = [];
        page.on("pageerror", (e) => failures.push(e.message));
        // Fulfill every request locally. Each page owns a separate Three shader registry.
        await page.route("**/*", (route) => {
          const url = new URL(route.request().url());
          if (url.origin !== "http://127.0.0.1") return route.abort();
          if (url.pathname === "/")
            return route.fulfill({
              contentType: "text/html",
              body: "<!doctype html><body></body>",
            });
          if (!/^\/broadcast\/stadium\/[\w.-]+\/[\w.-]+\.(glb|webp)$/.test(url.pathname))
            return route.abort();
          return route.fulfill({ path: resolve("public", "." + url.pathname) });
        });
        await page.goto("http://127.0.0.1/");
        await page.addScriptTag({ content: bundles.get(method) });
        const { frames, ...metrics } = await page.evaluate(
          (options) => window.compareCrowd(options),
          { ...settings, method, measure, capture: round === 0 },
        );
        if (failures.length) throw Error(failures.join("\n"));
        for (const { name, png } of frames)
          save(method + "-" + name + ".png", Buffer.from(png.split(",")[1], "base64"));
        runs.push({ round, method, ...metrics });
        save(
          "report.json",
          JSON.stringify(
            { settings, bundler: esbuild.version, chrome: browser.version(), runs },
            null,
            2,
          ),
        );
        process.stdout.write(round + " " + method + " " + metrics.gpu + "\n");
      } finally {
        await page.close();
      }
    }
} finally {
  await browser.close();
}
