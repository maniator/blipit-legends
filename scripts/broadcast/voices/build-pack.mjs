#!/usr/bin/env node
/**
 * Builds the optional studio-voice download in public/broadcast/voices/.
 *
 * Every input is a published npm tarball pinned by version and SHA-512, so the pack is
 * reproducible and the app never contacts a third party while running. The output is about
 * 110 MB and is not committed.
 *
 *   node scripts/broadcast/voices/build-pack.mjs
 *   BROADCAST_VOICES=skip  leaves the pack out; the app then offers device voices only.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const OUT = path.join(ROOT, "public/broadcast/voices");
const CACHE = path.join(ROOT, "node_modules/.cache/broadcast-voices");

/** Bump when any source or file name changes, so browsers fetch the new pack. */
const VERSION = "1";

const SOURCES = [
  {
    name: "kokoro-q8-shards",
    version: "1.0.0",
    integrity:
      "sha512-KoJQ203LxUOFrHAm12mu+hRmvqTmOcCgz61OVgTxmxX4isWaufLCF6kYz+QwOzVFYGNS62HHJWBHUbhzeoR43g==",
    license: "Apache-2.0 (Kokoro-82M by hexgrad, ONNX export by onnx-community)",
    files: Object.fromEntries(
      [0, 1, 2, 3, 4, 5].map((i) => [`kokoro-q8.part${i}.bin`, `model.part${i}.bin`]),
    ),
  },
  {
    name: "kokoro-js",
    version: "1.2.1",
    integrity:
      "sha512-oq0HZJWis3t8lERkMJh84WLU86dpYD0EuBPtqYnLlQzyFP1OkyBRDcweAqCfhNOpltyN9j/azp1H6uuC47gShw==",
    license: "Apache-2.0 (voice styles from Kokoro-82M by hexgrad)",
    files: {
      "voices/am_fenrir.bin": "am_fenrir.bin",
      "voices/am_michael.bin": "am_michael.bin",
      "voices/af_heart.bin": "af_heart.bin",
      LICENSE: "LICENSE-APACHE-2.0.txt",
    },
  },
  {
    name: "onnxruntime-web",
    version: "1.31.1",
    integrity:
      "sha512-5GeH+bWQ+HxM10z7erGlsWqryrwMbSvm/1tkIsKTT48g0fI19VXVVC435t4t7VsPdSQeS7NmuZPXrQ73k82URw==",
    license: "MIT (Microsoft)",
    files: {
      "dist/ort.wasm.min.mjs": "ort.mjs",
      "dist/ort-wasm-simd-threaded.mjs": "ort-wasm.mjs",
      "dist/ort-wasm-simd-threaded.wasm": "ort-wasm.wasm",
    },
  },
  {
    name: "phonemizer",
    version: "1.2.1",
    integrity:
      "sha512-v0KJ4mi2T4Q7eJQ0W15Xd4G9k4kICSXE8bpDeJ8jisL4RyJhNWsweKTOi88QXFc4r4LZlz5jVL5lCHhkpdT71A==",
    license: "Apache-2.0 wrapper; contains eSpeak NG, GPL-3.0-or-later",
    files: { "dist/phonemizer.js": "phonemizer.js" },
  },
];

const sha = (algorithm, data, encoding) => createHash(algorithm).update(data).digest(encoding);

const isCurrent = () => {
  try {
    const manifest = JSON.parse(readFileSync(path.join(OUT, "manifest.json"), "utf8"));
    return (
      manifest.version === VERSION &&
      manifest.files.every(
        (f) => sha("sha256", readFileSync(path.join(OUT, f.name)), "hex") === f.sha256,
      )
    );
  } catch {
    return false;
  }
};

const fetchTarball = async ({ name, version, integrity }) => {
  const cached = path.join(CACHE, `${name}-${version}.tgz`);
  const valid = (data) => `sha512-${sha("sha512", data, "base64")}` === integrity;
  if (existsSync(cached)) {
    const data = readFileSync(cached);
    if (valid(data)) return data;
  }
  const url = `https://registry.npmjs.org/${name}/-/${name}-${version}.tgz`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url} answered ${response.status}`);
  const data = Buffer.from(await response.arrayBuffer());
  if (!valid(data)) throw new Error(`${name}@${version} does not match its pinned hash`);
  mkdirSync(CACHE, { recursive: true });
  writeFileSync(cached, data);
  return data;
};

/** Reads the named regular files out of an npm tarball; nothing is written from archive paths. */
const readEntries = (tarball, wanted) => {
  const tar = gunzipSync(tarball);
  const found = new Map();
  for (let at = 0; at + 512 <= tar.length; ) {
    const text = (from, length) =>
      tar.toString("utf8", at + from, at + from + length).replace(/\0.*$/s, "");
    const name = text(0, 100);
    if (!name) break;
    const size = parseInt(text(124, 12), 8) || 0;
    const prefix = text(345, 155);
    const inside = (prefix ? `${prefix}/${name}` : name).replace(/^[^/]+\//, "");
    if (wanted.has(inside)) found.set(inside, tar.subarray(at + 512, at + 512 + size));
    at += 512 + Math.ceil(size / 512) * 512;
  }
  return found;
};

const build = async () => {
  const staging = `${OUT}.tmp`;
  rmSync(staging, { recursive: true, force: true });
  mkdirSync(staging, { recursive: true });
  const files = [];
  const notices = [];
  for (const source of SOURCES) {
    const entries = readEntries(await fetchTarball(source), new Set(Object.keys(source.files)));
    for (const [from, to] of Object.entries(source.files)) {
      const data = entries.get(from);
      if (!data) throw new Error(`${source.name} has no ${from}`);
      writeFileSync(path.join(staging, to), data);
      if (to.endsWith(".txt")) continue;
      files.push({ name: to, bytes: data.length, sha256: sha("sha256", data, "hex") });
    }
    notices.push(`${source.name}@${source.version}: ${source.license}`);
  }
  notices.push("", "Full license texts and source code: /broadcast/third-party-licenses.txt");
  writeFileSync(path.join(staging, "NOTICES.txt"), `${notices.join("\n")}\n`);
  writeFileSync(
    path.join(staging, "manifest.json"),
    `${JSON.stringify({ version: VERSION, files }, null, 2)}\n`,
  );
  rmSync(OUT, { recursive: true, force: true });
  renameSync(staging, OUT);
  return files.reduce((sum, f) => sum + f.bytes, 0);
};

if (process.env.BROADCAST_VOICES === "skip") {
  console.log("Studio voices skipped; the app will offer device voices only.");
} else if (isCurrent()) {
  console.log("Studio voices are up to date.");
} else {
  const bytes = await build();
  console.log(`Studio voices ready: ${(bytes / 1e6).toFixed(1)} MB in ${path.relative(ROOT, OUT)}`);
}
