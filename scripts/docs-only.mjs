/**
 * Tells a workflow whether a pull request changes only documents, so that it can leave out the
 * tests and the build. Run it from the checked-out merge commit, with at least two commits of
 * history. When in doubt the answer is no, and everything runs.
 */
import { execFileSync } from "node:child_process";
import { appendFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

/** Documents that a unit test reads. `src/__tests__/docs-only.test.ts` checks this list. */
const READ_BY_TESTS = ["docs/broadcast/assets.md"];

/** Describes a package or the help site, and is no part of what they build. */
const ABOUT_A_PACKAGE = /^(packages\/[^/]+|help-site)\/(README\.md|docs\/.+\.md)$/;

/** Any other Markdown in here is part of the app, the help site or a test. */
const IN_THE_APP = /^(src|packages|public|help-site)\//;

const DOCUMENT_FOLDERS =
  /^(docs|_bmad|_bmad-output|\.agents|\.claude|\.github\/(agents|docs|instructions|ISSUE_TEMPLATE))\//;

export const isDocument = (file) =>
  (!IN_THE_APP.test(file) || ABOUT_A_PACKAGE.test(file)) &&
  !READ_BY_TESTS.includes(file) &&
  (file.endsWith(".md") || DOCUMENT_FOLDERS.test(file));

export const isDocsOnly = (files) => files.length > 0 && files.every(isDocument);

/** What the pull request changes. A moved file counts under its old name too. */
const changedFiles = () =>
  execFileSync("git", ["diff", "--name-only", "--no-renames", "-z", "HEAD^1", "HEAD"], {
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  })
    .split("\0")
    .filter(Boolean);

const main = () => {
  let docsOnly = false;
  if (process.env.GITHUB_EVENT_NAME === "pull_request") {
    try {
      docsOnly = isDocsOnly(changedFiles());
    } catch (error) {
      console.warn(`Could not list the changed files, so everything runs. ${error}`);
    }
  }
  console.log(docsOnly ? "Only documents changed: nothing to test." : "Running everything.");
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `docs-only=${docsOnly}\n`);
  }
};

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) main();
