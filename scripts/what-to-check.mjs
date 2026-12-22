/**
 * Tells a workflow which checks a pull request needs, from the files it changes. Run it from the
 * checked-out merge commit, with at least two commits of history. When in doubt, and on every push
 * to master, everything runs.
 *
 * It prints these outputs:
 * - docs-only: "true" when there is nothing to test or build.
 * - packages: the packages to check, as arguments for `yarn packages:check`: those that changed and
 *   those that use them. Empty for none.
 * - unit: which of the app's unit tests run: "all", "changed" (those that import, directly or not,
 *   a file that changed) or "none".
 * - browser: "true" when the browser tests run.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

/** Documents that a unit test reads. `src/__tests__/what-to-check.test.ts` checks this list. */
const READ_BY_TESTS = ["docs/broadcast/assets.md"];

/** Describes a package or the help site, and is no part of what they build. */
const ABOUT_A_PACKAGE = /^(packages\/[^/]+|help-site)\/(README\.md|docs\/.+\.md)$/;

/** Any other Markdown in here is part of the app, the help site or a test. */
const IN_THE_APP = /^(src|packages|public|help-site)\//;

const DOCUMENT_FOLDERS =
  /^(docs|_bmad|_bmad-output|\.agents|\.claude|\.github\/(agents|docs|instructions|ISSUE_TEMPLATE))\//;

/** Runs in a unit test only, so the app, the browser tests and other packages never see it. */
const UNIT_TEST = /\.test\.tsx?$/;
const PACKAGE_TEST = /\.(test|testHelper)\.ts$|^packages\/[^/]+\/vitest\.(config|setup)\.ts$/;

/** Vitest follows imports of these. Anything else in a package may be read in another way. */
const PACKAGE_CODE = /^packages\/[^/]+\/src\/.+\.(ts|json)$/;

const FOLDER = path.resolve(import.meta.dirname, "../packages");

/** Folder name to package.json. */
const MANIFESTS = Object.fromEntries(
  readdirSync(FOLDER).map((folder) => [
    folder,
    JSON.parse(readFileSync(path.join(FOLDER, folder, "package.json"), "utf8")),
  ]),
);
const PACKAGES = Object.keys(MANIFESTS);

/**
 * A package and all that use it, directly or not. Turborepo's own `...name` can't tell this: the
 * app uses every package, and to Turborepo every package also depends on the app's folder.
 */
export const withUsers = (name, manifests = MANIFESTS) => {
  const found = new Set([name]);
  for (const used of found) {
    for (const [folder, { dependencies, devDependencies }] of Object.entries(manifests)) {
      if (manifests[used].name in { ...dependencies, ...devDependencies }) found.add(folder);
    }
  }
  return [...found];
};

export const isDocument = (file) =>
  (!IN_THE_APP.test(file) || ABOUT_A_PACKAGE.test(file)) &&
  !READ_BY_TESTS.includes(file) &&
  (file.endsWith(".md") || DOCUMENT_FOLDERS.test(file));

const EVERYTHING = { packages: PACKAGES, unit: "all", browser: true };

/** What one file calls for. A package never imports the app, but the app uses every package. */
const checksFor = (file) => {
  if (isDocument(file)) return { packages: [], unit: "none", browser: false };

  const name = file.match(/^packages\/([^/]+)\//)?.[1];
  // A package that is gone can't be checked by itself.
  if (name && !PACKAGES.includes(name)) return EVERYTHING;
  if (name && PACKAGE_TEST.test(file)) return { packages: [name], unit: "none", browser: false };
  if (name) {
    const unit = PACKAGE_CODE.test(file) ? "changed" : "all";
    return { packages: withUsers(name), unit, browser: true };
  }

  if (file.startsWith("src/")) return { packages: [], unit: "all", browser: !UNIT_TEST.test(file) };
  if (file.startsWith("public/")) return { packages: [], unit: "all", browser: true };
  if (/^(help-site|e2e\/tests|e2e\/utils)\//.test(file)) {
    return { packages: [], unit: "none", browser: true };
  }
  return EVERYTHING;
};

const UNIT = ["none", "changed", "all"];

export const whatToCheck = (files) => {
  const checks = files.length > 0 ? files.map(checksFor) : [EVERYTHING];
  return {
    docsOnly: files.length > 0 && files.every(isDocument),
    packages: PACKAGES.filter((name) => checks.some(({ packages }) => packages.includes(name))),
    unit: UNIT[Math.max(...checks.map(({ unit }) => UNIT.indexOf(unit)))],
    browser: checks.some(({ browser }) => browser),
  };
};

/** What the pull request changes. A moved file counts under its old name too. */
const changedFiles = () =>
  execFileSync("git", ["diff", "--name-only", "--no-renames", "-z", "HEAD^1", "HEAD"], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  })
    .split("\0")
    .filter(Boolean);

const main = () => {
  let files = [];
  if (process.env.GITHUB_EVENT_NAME === "pull_request") {
    try {
      files = changedFiles();
    } catch (error) {
      console.warn(`Could not list the changed files, so everything runs. ${error}`);
    }
  }
  const { docsOnly, packages, unit, browser } = whatToCheck(files);
  const outputs = [
    `docs-only=${docsOnly}`,
    `packages=${packages.map((name) => `--filter=${MANIFESTS[name].name}`).join(" ")}`,
    `unit=${unit}`,
    `browser=${browser}`,
  ].join("\n");
  console.log(outputs);
  if (process.env.GITHUB_OUTPUT) appendFileSync(process.env.GITHUB_OUTPUT, `${outputs}\n`);
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
