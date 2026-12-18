import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

import { packFiles } from "./manifest";
import { PACK_BYTES } from "./protocol";

it("pins every self-hosted inference asset and reports the complete uncompressed pack size", () => {
  expect(Object.values(packFiles).reduce((total, file) => total + file.bytes, 0)).toEqual(
    PACK_BYTES,
  );
  for (const [key, file] of Object.entries(packFiles)) {
    if (key === "model" || key === "voices") {
      expect(file.url).toMatch(
        /^https:\/\/huggingface\.co\/KittenML\/kitten-tts-nano-0\.8-int8\/resolve\/[a-f0-9]{40}\//,
      );
      expect(file.sha256).toMatch(/^[a-f0-9]{64}$/);
      continue;
    }
    const path =
      key === "wasm" ? "onnxruntime-web/dist/ort-wasm-simd-threaded.wasm" : "misaki-js/data/" + key;
    const bytes = readFileSync(join("node_modules", path));
    expect(bytes.length).toBe(file.bytes);
    expect(createHash("sha256").update(bytes).digest("hex")).toEqual(file.sha256);
  }
});
