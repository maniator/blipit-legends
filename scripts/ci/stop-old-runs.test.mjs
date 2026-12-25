import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const read = (file) =>
  readFileSync(fileURLToPath(new URL(`../../.github/workflows/${file}`, import.meta.url)), "utf8");

const format = (text, ...values) => text.replace(/\{(\d+)\}/g, (_, i) => values[i]);

/** Fills in the few GitHub expressions that these workflows use, which JavaScript reads the same. */
const fill = (text, github) =>
  text.replace(/\$\{\{ (.+?) \}\}/g, (_, code) =>
    new Function("github", "format", `return ${code.replace(/(?<=\w)\.(?=[a-z])/g, "?.")}`)(
      github,
      format,
    ),
  );

/** The runs that a new run replaces or waits for, and whether it cancels them. */
const concurrency = (file, github) => {
  const [, group, cancel] = read(file).match(
    /^concurrency:\n  group: (.+)\n  cancel-in-progress: (.+)$/m,
  );
  return { group: fill(group, github), cancels: fill(cancel, github) === "true" };
};

const pullRequest = (action, ref, draft = false) => ({
  event_name: "pull_request",
  run_id: 1,
  ref,
  head_ref: "some-branch",
  repository: "o/r",
  event: { action, pull_request: { number: 7, draft, head: { repo: { full_name: "o/r" } } } },
});
const push = (run_id) => ({
  event_name: "push",
  run_id,
  ref: "refs/heads/master",
  head_ref: "",
  event: {},
});
const updated = pullRequest("synchronize", "refs/pull/7/merge");
/** Once it has merged, GitHub gives the base branch as the ref. */
const merged = pullRequest("closed", "refs/heads/master");
const closed = pullRequest("closed", "refs/pull/7/merge");

const LISTEN_THEMSELVES = [
  "playwright-e2e.yml",
  "playwright-3d.yml",
  "photo-booth.yml",
  "update-visual-snapshots.yml",
];

test("a pull request that closes or merges stops its own runs, and none on master", () => {
  for (const file of ["ci.yml", ...LISTEN_THEMSELVES]) {
    const stopper = file === "ci.yml" ? "stop-closed.yml" : file;
    assert.match(read(stopper), /^    types: \[(.+, )?closed\]$/m, stopper);
    for (const end of [merged, closed]) {
      const { group, cancels } = concurrency(stopper, end);
      assert.equal(group, concurrency(file, updated).group, file);
      assert.equal(cancels, true, file);
      assert.notEqual(group, concurrency(file, push(2)).group, file);
    }
  }
});

test("the run of a closed pull request skips every job, so it needs no machine", () => {
  for (const file of LISTEN_THEMSELVES) {
    const conditions = [...read(file).matchAll(/^    if: (?:>-\n      )?(\$\{\{ github.+\}\})$/gm)];
    assert.ok(conditions.length > 0, file);
    for (const [, condition] of conditions) {
      assert.equal(fill(condition, merged), "false", file);
      assert.equal(fill(condition, closed), "false", file);
      assert.equal(fill(condition, updated), "true", file);
      assert.equal(fill(condition, push(2)), "true", file);
    }
  }
});

test("on master a running run finishes, and only the newest one waits for it", () => {
  for (const file of ["ci.yml", "lint.yml", "playwright-3d.yml"]) {
    const { group, cancels } = concurrency(file, push(2));
    assert.equal(group, concurrency(file, push(3)).group, file);
    assert.equal(cancels, false, file);
    assert.equal(concurrency(file, updated).cancels, true, file);
  }
});

test("a skipped required check can't let a reopened pull request merge", () => {
  for (const file of ["ci.yml", "lint.yml"]) {
    const trigger = read(file).split(/^jobs:$/m)[0];
    assert.doesNotMatch(trigger, /closed|converted_to_draft/, file);
  }
  // Failed tests must fail it, and a replaced run must not wait for a machine to run it.
  assert.match(
    read("ci.yml"),
    /^  build:\n    needs: .+\n(    #.+\n)*    if: \$\{\{ !cancelled\(\) \}\}$/m,
  );
});
