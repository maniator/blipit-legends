// Build one self-contained cue sheet per pair. Pass "render" to download the
// pinned pack and render ordinary calls. Render the directed takes separately
// with build-broadcast-performances.py. Use "pack" only after listening.
// Requires the same Node/Playwright versions as the app, plus FFmpeg for pack.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";
import { build, preview } from "vite";

import {
  isPerformance,
  localFlightText,
} from "../src/features/gameplay/broadcast/commentary/performance.ts";
import { BOOTH_CLIPS } from "../src/features/gameplay/broadcast/commentary/voiceIndex.ts";

const scratch = process.argv[3] ?? "tmp-local-voices";
const feature = "src/features/gameplay/broadcast/commentary";
const rate = 24000;
const pairs = ["classic", "alternate"];
const scripts = JSON.parse(fs.readFileSync("scripts/broadcast-voices.json", "utf8"));
const overrides = JSON.parse(fs.readFileSync("scripts/broadcast-local-lines.json", "utf8"));
const keys = Object.keys(BOOTH_CLIPS);
if (keys.length !== Object.keys(scripts).length - 5) throw Error("Check the studio cue sheet");
// Append local-only calls after the shared cues to preserve every existing offset.
keys.push(...Object.keys(localFlightText));
const directed = (key) => isPerformance(key) || Object.hasOwn(localFlightText, key);

const input = (pair, key) =>
  path.join(scratch, (directed(key) ? "directed-" : "kit-") + pair, key + ".f32");
function reading(pair, key) {
  const role = scripts[key].model === "chatterbox-turbo" ? "analyst" : "lead";
  const energy = /^(ball\d|strike\d|foul|alive)/.test(key)
    ? "calm"
    : /^(solo|twoRun|threeRun|slam|walkOff|late|doublePlay|deepFlight|inTheGap|previewLead)/.test(
          key,
        )
      ? "excited"
      : "normal";
  const text = overrides[pair]?.[key] ?? overrides.common[key] ?? scripts[key].script;
  return { pair, role, energy, text };
}

async function render() {
  const root = fs.mkdtempSync("tmp-local-render-");
  // Exercise the actual, hash-checked browser worker. No replacement G2P,
  // inference settings, recording of a person or speech API involved.
  fs.writeFileSync(
    root + "/index.html",
    `<script type="module">
    import Speech from "../${feature}/pack/voiceWorker.ts?worker";
    const worker = new Speech({type:"module"});
    window.send = (request) => new Promise((resolve,reject) => {
      worker.onerror = e => reject(new Error(e.message));
      worker.onmessage = ({data}) => {
        if(data.type === "failed") reject(new Error(data.reason));
        if(data.type === "ready") resolve(true);
        if(data.type !== "result") return;
        if(!data.samples) return reject(new Error("Render failed"));
        const bytes = new Uint8Array(data.samples.buffer);
        let wav = "";
        for(let i=0;i<bytes.length;i+=16384) wav+=String.fromCharCode(...bytes.subarray(i,i+16384));
        resolve(btoa(wav));
      };
      worker.postMessage(request);
    });
  </script>`,
  );
  const config = { root, configFile: false, worker: { format: "es" } };
  await build(config);
  const server = await preview({ ...config, preview: { host: "127.0.0.1" } });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.goto(server.resolvedUrls.local[0]);
    await page.evaluate(() => window.send({ type: "open", download: true }));
    let id = 0;
    for (const pair of pairs) {
      fs.mkdirSync(path.join(scratch, "kit-" + pair), { recursive: true });
      for (const key of keys) {
        if (directed(key)) continue;
        process.stdout.write(pair + " " + key + "\n");
        const line = reading(pair, key);
        const data = await page.evaluate((req) => window.send(req), {
          type: "render",
          id: ++id,
          line,
        });
        fs.writeFileSync(input(pair, key), Buffer.from(data, "base64"));
      }
    }
  } finally {
    await browser.close();
    await server.close();
    fs.rmSync(root, { recursive: true, force: true });
  }
}

function encode(data, options) {
  return execFileSync(
    "ffmpeg",
    [
      "-y",
      "-v",
      "error",
      "-threads",
      "1",
      "-filter_threads",
      "1",
      "-f",
      "f32le",
      "-ar",
      String(rate),
      "-ac",
      "1",
      "-i",
      "pipe:0",
      ...options,
    ],
    { input: data },
  );
}

function pack(pair) {
  const gap = Buffer.alloc(Math.round(rate * 0.18) * 4);
  const parts = [gap];
  const clips = {};
  let offset = gap.length / 4;
  for (const key of keys) {
    let pcm = fs.readFileSync(input(pair, key));
    // Keep the three-part question and answer inside the booth watchdog.
    // Shorten longer takes with pitch-preserving time compression.
    const seconds = pcm.length / (4 * rate);
    const target = directed(key) ? Infinity : Math.max(BOOTH_CLIPS[key][1] - 0.08, 1.62);
    if (seconds > target)
      pcm = encode(pcm, [
        "-af",
        "atempo=" + Math.min(1.19, seconds / target),
        "-f",
        "f32le",
        "pipe:1",
      ]);
    const wave = new Float32Array(pcm.buffer, pcm.byteOffset, pcm.length / 4);
    let peak = 0,
      sum = 0;
    for (const x of wave) {
      peak = Math.max(peak, Math.abs(x));
      sum += x * x;
    }
    if (!peak || !Number.isFinite(sum)) throw Error(key);
    const gain = Math.min(0.7 / peak, 0.115 / Math.sqrt(sum / wave.length));
    for (let i = 0; i < wave.length; i++)
      wave[i] *= gain * Math.min(1, i / 120, (wave.length - 1 - i) / 120);
    clips[key] = [
      Number((offset / rate).toFixed(5)),
      Number((wave.length / rate + 0.055).toFixed(5)),
    ];
    parts.push(pcm, gap);
    offset += wave.length + gap.length / 4;
  }
  const output = "public/broadcast/voices/v1/" + pair + ".mp3";
  encode(Buffer.concat(parts), ["-b:a", "64k", "-map_metadata", "-1", output]);
  return { bytes: fs.statSync(output).size, clips };
}

if (process.argv[2] === "render") await render();
else if (process.argv[2] === "pack") {
  for (const pair of pairs)
    for (const key of keys) {
      const file = input(pair, key);
      if (!fs.existsSync(file)) throw Error("Missing reviewed take " + file);
    }
  const banks = Object.fromEntries(pairs.map((pair) => [pair, pack(pair)]));
  fs.writeFileSync(
    feature + "/localBanks.ts",
    "// Generated with scripts/build-broadcast-local.mjs. Times in seconds.\n" +
      "export const localBanks = " +
      JSON.stringify(banks) +
      " as const;\n",
  );
} else throw Error("Use render or pack followed by the scratch directory");
