/**
 * Runs one part of the app's unit tests, for the CI workflow:
 *
 *   node scripts/unit-tests.mjs counted   all tests but the long ones, held to the coverage limits
 *   node scripts/unit-tests.mjs long 1/3  a third of the long ones, without counting coverage
 *
 * Anything after that goes to Vitest. `--changed` turns coverage off, because then only some of the
 * tests run.
 *
 * The long files play and film complete games in 3D, and counting coverage makes them take nearly
 * twice as long. They are listed with their seconds in `long-unit-tests.json`, which also splits
 * them evenly. A file that isn't listed is counted, so a new, renamed or forgotten one still runs.
 * `yarn test:coverage` still counts everything.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = path.resolve(import.meta.dirname, "..");

/** File to seconds. Only the proportions matter. */
const readLong = () =>
  Object.fromEntries(
    Object.entries(
      JSON.parse(readFileSync(path.join(import.meta.dirname, "long-unit-tests.json"), "utf8")),
    ).filter(([file]) => file.startsWith("src/") && existsSync(path.join(ROOT, file))),
  );

/** Splits the files into parts that take about as long: the longest first, each to the shortest part. */
export const split = (seconds, count) => {
  const parts = Array.from({ length: count }, () => ({ files: [], total: 0 }));
  const longestFirst = Object.entries(seconds).sort(([a, x], [b, y]) => y - x || (a < b ? -1 : 1));
  for (const [file, time] of longestFirst) {
    const part = parts.reduce((least, other) => (other.total < least.total ? other : least));
    part.files.push(file);
    part.total += time;
  }
  return parts.map(({ files }) => files);
};

/** What to pass to Vitest, or null when the part is empty. */
export const vitestArguments = ([kind, ...rest], seconds = readLong()) => {
  if (kind === "counted") {
    const coverage = rest.some((argument) => argument.startsWith("--changed"))
      ? []
      : ["--coverage"];
    // Unlike file names, Vitest reads these from its own root, which is src/.
    const long = Object.keys(seconds)
      .filter((file) => file.startsWith("src/"))
      .map((file) => `--exclude=${file.replace(/^src\//, "")}`);
    return ["run", ...coverage, ...long, ...rest];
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
    const { status } = spawnSync("yarn", ["vitest", ...args], { cwd: ROOT, stdio: "inherit" });
    process.exitCode = status ?? 1;
  } else console.log("No long tests are left for this part.");
}
