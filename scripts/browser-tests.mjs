/**
 * Runs one part of the browser tests, for the Playwright E2E workflow:
 *
 *   node scripts/browser-tests.mjs 1/3 --project=desktop --project=pixel-7
 *
 * Playwright's own `--shard` cuts the list of tests into blocks, so one part gets all the tests
 * that play games and takes almost twice as long as another. This deals the tests out one by one
 * instead, like cards. Everything after the part goes to Playwright. Tests that must run one after
 * the other (`mode: "serial"`) would be separated, so they can't be used here.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";

const SPECS = path.resolve(import.meta.dirname, "../e2e/tests");

/** What separates the names in one line of a Playwright test list. */
const BETWEEN = " › ";

/** Every test of Playwright's JSON report as a line of a test list. */
export const listTests = ({ suites }) => {
  const lines = [];
  const visit = (suite, names) => {
    for (const { title, file, tests } of suite.specs ?? [])
      for (const { projectName } of tests) {
        const line = [`[${projectName}]`, file, ...names, title];
        // Playwright would look for another test, and this one would never run.
        if (line.some((name) => /[›\n]/.test(name) || name !== name.trim()))
          throw new Error(`Playwright can't find a test by this name: ${line.join(BETWEEN)}`);
        lines.push(line.join(BETWEEN));
      }
    // Playwright leaves a group without a name out of the names of its tests.
    for (const inner of suite.suites ?? [])
      visit(inner, inner.title ? [...names, inner.title] : names);
  };
  for (const file of suites) visit(file, []);
  return lines.sort();
};

/** One part of the tests, by "1/3". */
export const deal = (lines, part) => {
  const [, number, count] = part?.match(/^([1-9]\d*)\/([1-9]\d*)$/) ?? [];
  if (!number || Number(number) > Number(count)) throw new Error('Say which part to run: "1/3".');
  return lines.filter((_, i) => i % Number(count) === Number(number) - 1);
};

const findTests = (args) => {
  const report = execFileSync("npx", ["playwright", "test", "--list", "--reporter=json", ...args], {
    encoding: "utf8",
    maxBuffer: 1e9,
    stdio: ["ignore", "pipe", "inherit"],
  });
  return listTests(JSON.parse(report));
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [part, ...args] = process.argv.slice(2);
  const tests = deal(findTests(args), part);
  if (tests.length === 0) throw new Error("There are no tests in this part.");
  const list = path.join(mkdtempSync(path.join(tmpdir(), "browser-tests-")), "tests.txt");
  writeFileSync(list, tests.join("\n"));
  const partArgs = [`--test-list=${list}`, ...args];
  // Playwright passes over a line that it can't find, and that test would never run.
  if (findTests(partArgs).join("\n") !== tests.join("\n"))
    throw new Error("Playwright finds other tests than the ones in this part.");
  for (const file of new Set(tests.map((line) => line.split(BETWEEN)[1])))
    if (/["']serial["']/.test(readFileSync(path.join(SPECS, file), "utf8")))
      throw new Error(`${file} has tests that must stay together, and the parts separate them.`);
  const { status } = spawnSync("npx", ["playwright", "test", ...partArgs], { stdio: "inherit" });
  process.exitCode = status ?? 1;
}
