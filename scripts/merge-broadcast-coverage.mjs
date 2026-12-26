/**
 * Merges the broadcast shards' Vitest blob reports and checks coverage thresholds.
 *
 *   node scripts/merge-broadcast-coverage.mjs .vitest-reports
 *
 * Each report already holds Istanbul counts for every file. They are merged with
 * istanbul-lib-coverage 3.2.2, the same library Vitest 3.2.4 uses, copied under
 * scripts/vendor so this job does not install the workspace. Thresholds are read
 * from the broadcast Vitest config, which is the check `vitest --merge-reports` made.
 */
import { createRequire } from "node:module";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const require = createRequire(import.meta.url);
const { createCoverageMap } = require("./vendor/istanbul-lib-coverage");

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONFIG = path.join(ROOT, "packages/broadcast/vitest.config.ts");
const KINDS = ["lines", "statements", "functions", "branches"];

// Vitest writes blob reports with flatted (ISC, (c) 2020-present Andrea Giammarchi).
const { parse: parseJson } = JSON;
const object = "object";
const ignore = {};
const noop = (_, value) => value;
const primitives = (value) => (value instanceof String ? String(value) : value);
const Primitives = (_, value) => (typeof value === "string" ? new String(value) : value);

const revive = (input, parsed, output, reviveValue) => {
  const lazy = [];
  for (const key of Object.keys(output)) {
    const value = output[key];
    if (value instanceof String) {
      const next = input[value];
      if (typeof next === object && next && !parsed.has(next)) {
        parsed.add(next);
        output[key] = ignore;
        lazy.push({ key, args: [input, parsed, next, reviveValue] });
      } else output[key] = reviveValue.call(output, key, next);
    } else if (output[key] !== ignore) output[key] = reviveValue.call(output, key, value);
  }
  for (const { key, args } of lazy) output[key] = reviveValue.call(output, key, revive(...args));
  return output;
};

/** @param {string} text */
export const parseBlob = (text) => {
  const input = parseJson(text, Primitives).map(primitives);
  const value = input[0];
  const revived =
    typeof value === object && value ? revive(input, new Set(), value, noop) : value;
  return noop.call({ "": revived }, "", revived);
};

/** @param {string} source */
export const thresholdsFrom = (source) => {
  const found = source.match(
    /thresholds:\s*\{\s*lines:\s*(\d+),\s*functions:\s*(\d+),\s*branches:\s*(\d+),\s*statements:\s*(\d+),?\s*\}/,
  );
  if (!found) throw new Error("Could not read coverage thresholds from the broadcast Vitest config.");
  const [, lines, functions, branches, statements] = found;
  return {
    lines: Number(lines),
    functions: Number(functions),
    branches: Number(branches),
    statements: Number(statements),
  };
};

/** @param {Record<string, object>[]} reports */
export const summarize = (reports) => {
  if (reports.length === 0) throw new Error("There are no coverage reports to merge.");
  const map = createCoverageMap({});
  for (const report of reports) map.merge(report);
  const summary = map.getCoverageSummary();
  return Object.fromEntries(
    KINDS.map((name) => [
      name,
      { total: summary[name].total, covered: summary[name].covered, pct: summary[name].pct },
    ]),
  );
};

/**
 * @param {Record<string, { pct: number }>} summary
 * @param {Record<string, number>} thresholds
 */
export const belowThreshold = (summary, thresholds) =>
  Object.entries(thresholds).flatMap(([name, threshold]) => {
    const actual = summary[name];
    if (!actual) throw new Error(`Coverage has no ${name} total.`);
    return actual.pct < threshold
      ? [`Coverage for ${name} (${actual.pct}%) does not meet global threshold (${threshold}%)`]
      : [];
  });

const coverageFrom = (file) => {
  const report = parseBlob(readFileSync(file, "utf8"));
  if (!report?.[4] || typeof report[4] !== "object")
    throw new Error(`${file} is not a Vitest blob report.`);
  return report[4];
};

const main = (directory) => {
  const files = readdirSync(directory)
    .filter((name) => name.endsWith(".json"))
    .map((name) => path.join(directory, name));
  if (files.length === 0) throw new Error(`No blob reports in ${directory}.`);
  const summary = summarize(files.map(coverageFrom));
  const thresholds = thresholdsFrom(readFileSync(CONFIG, "utf8"));
  for (const name of KINDS) {
    const counts = summary[name];
    console.log(
      `${name} ${counts.pct}% (${counts.covered}/${counts.total}), threshold ${thresholds[name]}%`,
    );
  }
  const failures = belowThreshold(summary, thresholds);
  for (const failure of failures) console.error(`ERROR: ${failure}`);
  if (failures.length > 0) process.exitCode = 1;
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  main(path.resolve(process.argv[2] ?? ""));
