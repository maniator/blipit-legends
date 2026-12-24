/**
 * Runs one part of the broadcast package tests for CI.
 *
 *   node scripts/broadcast-tests.mjs counted
 *   node scripts/broadcast-tests.mjs long 1/3
 */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

import { split } from "./unit-tests.mjs";

const ROOT = path.resolve(import.meta.dirname, "..");
const YARN = path.join(ROOT, ".yarn", "releases", "yarn-4.19.0.cjs");
const PACKAGE_PREFIX = "packages/broadcast/";

/** File to seconds, relative to the package's Vitest root. */
const readLong = () =>
  Object.fromEntries(
    Object.entries(
      JSON.parse(readFileSync(path.join(import.meta.dirname, "long-unit-tests.json"), "utf8")),
    )
      .filter(([file]) => file.startsWith(PACKAGE_PREFIX))
      .map(([file, seconds]) => [file.slice(PACKAGE_PREFIX.length), seconds]),
  );

/** What to pass to broadcast's Vitest config. */
export const vitestArguments = ([kind, ...rest], seconds = readLong()) => {
  if (kind === "counted") {
    const excluded = Object.keys(seconds).map((file) => `--exclude=${file}`);
    const coverage = rest.includes("--coverage") ? [] : ["--coverage"];
    return ["run", ...coverage, ...excluded, ...rest];
  }
  const [, part, count] = (kind === "long" && rest[0]?.match(/^([1-9]\d*)\/([1-9]\d*)$/)) || [];
  if (!part || Number(part) > Number(count))
    throw new Error('Say which part to run: "counted", or "long 1/3".');
  const files = split(seconds, Number(count))[Number(part) - 1];
  return files.length > 0 ? ["run", ...files, ...rest.slice(1)] : null;
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = vitestArguments(process.argv.slice(2));
  if (args) {
    const config = path.join("packages", "broadcast", "vitest.config.ts");
    const { status } = spawnSync(process.execPath, [YARN, "vitest", "--config", config, ...args], {
      cwd: ROOT,
      stdio: "inherit",
    });
    process.exitCode = status ?? 1;
  } else process.stdout.write("No long tests are left for this part.\n");
}
