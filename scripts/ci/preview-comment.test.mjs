import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const workflow = readFileSync(join(root, ".github/workflows/preview.yml"), "utf8");

const scriptAfter = (name) => {
  const section = workflow.split(`      - name: ${name}\n`)[1];
  assert.ok(section, `missing step: ${name}`);
  const match = section.match(/ {8}run: \|\n((?: {10}.*\n|\n)+)/);
  assert.ok(match, `missing script: ${name}`);
  return match[1].replace(/^ {10}/gm, "");
};

const comment = scriptAfter("Comment with the link");
const cleanUp = scriptAfter("Delete the comment with the link");
const MARKER = workflow.match(/^ {2}MARKER: "(.+)"$/m)[1];
const ADDRESS = "https://preview.example";

/** Stands in for GitHub's command: keeps the comments in a file, and answers with Vercel's status. */
const GH = `#!/usr/bin/env node
const { spawnSync } = require("node:child_process");
const { readFileSync, writeFileSync } = require("node:fs");
const { COMMENTS, VERCEL } = process.env;
const args = process.argv.slice(2);
const after = (flag) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : undefined);
const path = args.find((arg) => arg.startsWith("repos/"));
const body = args.find((arg) => arg.startsWith("body="))?.slice(5);
const id = Number(path.split("/").pop());
const answer = (input) => {
  const { status, stdout } = spawnSync("jq", ["-r", after("--jq")], { input: JSON.stringify(input) });
  process.stdout.write(stdout);
  process.exit(status);
};
if (path.endsWith("/status")) {
  const vercel = { context: "Vercel", state: VERCEL, target_url: "https://vercel.example/log" };
  answer({ statuses: [{ context: "Other", state: "success" }, ...(VERCEL ? [vercel] : [])] });
}
const comments = JSON.parse(readFileSync(COMMENTS, "utf8"));
const save = (next) => writeFileSync(COMMENTS, JSON.stringify(next));
if (after("-X") === "DELETE") save(comments.filter((one) => one.id !== id));
else if (after("-X") === "PATCH") save(comments.map((one) => (one.id === id ? { ...one, body } : one)));
else if (body) save([...comments, { id: comments.length + 1, user: { login: "github-actions[bot]" }, body }]);
else answer(comments);
`;

const others = [
  { id: 1, user: { login: "someone" }, body: `${MARKER} quoted by a person` },
  { id: 2, user: { login: "github-actions[bot]" }, body: "<!-- photo-booth -->" },
];

/** A pull request with two comments that aren't the workflow's, and a way to run its steps on it. */
const pullRequest = (t) => {
  const dir = mkdtempSync(join(tmpdir(), "preview-comment-"));
  t.after(() => rmSync(dir, { recursive: true }));
  const COMMENTS = join(dir, "comments.json");
  writeFileSync(COMMENTS, JSON.stringify(others));
  writeFileSync(join(dir, "gh"), GH, { mode: 0o755 });
  writeFileSync(join(dir, "sleep"), "#!/bin/sh\n", { mode: 0o755 });
  /** Runs a step, and gives back the comments of the workflow after it. */
  return (script, env) => {
    const result = spawnSync("bash", ["-e", "-c", script], {
      encoding: "utf8",
      env: {
        ...process.env,
        PATH: `${dir}${delimiter}${process.env.PATH}`,
        ISSUES: "repos/o/r/issues",
        BUILDS: "repos/o/r/commits/abc/status",
        PULL_REQUEST: "7",
        COMMENTS,
        MARKER,
        ADDRESS,
        ...env,
      },
    });
    assert.ifError(result.error);
    assert.equal(result.status, 0, result.stderr);
    const comments = JSON.parse(readFileSync(COMMENTS, "utf8"));
    assert.deepEqual(comments.slice(0, 2), others, "leaves other comments alone");
    return comments.slice(2).map(({ body }) => body);
  };
};

test("a pull request has one comment with the link, and a push updates it", (t) => {
  const run = pullRequest(t);
  const [first, ...more] = run(comment, { VERCEL: "success", SOURCE: "commit-1" });
  assert.deepEqual(more, []);
  assert.ok(first.startsWith(`${MARKER}\n`));
  assert.match(first, /\[Open the preview\]\(https:\/\/preview\.example\)\*\* of commit-1\./);
  assert.doesNotMatch(first, /hasn't finished/);

  const second = run(comment, { VERCEL: "success", SOURCE: "commit-2" });
  assert.deepEqual(second, [first.replace("commit-1", "commit-2")]);
});

test("a failed build links Vercel's log and not the preview", (t) => {
  const run = pullRequest(t);
  run(comment, { VERCEL: "success", SOURCE: "commit-1" });
  for (const VERCEL of ["failure", "error"]) {
    const [body, ...more] = run(comment, { VERCEL, SOURCE: "commit-2" });
    assert.deepEqual(more, []);
    assert.match(body, /couldn't build a preview of commit-2.*\(https:\/\/vercel\.example\/log\)/);
    assert.equal(body.match(/\]\(/g).length, 1, "the log is the only link");
  }
});

test("a build that isn't done, or that Vercel says nothing about, comes with a warning", (t) => {
  const run = pullRequest(t);
  for (const VERCEL of ["pending", ""]) {
    const [body, ...more] = run(comment, { VERCEL, SOURCE: "commit-1" });
    assert.deepEqual(more, []);
    assert.match(body, /\(https:\/\/preview\.example\).*hasn't finished building/);
  }
});

test("the comment goes with the preview, and only that one", (t) => {
  const run = pullRequest(t);
  assert.deepEqual(run(cleanUp), []);
  run(comment, { VERCEL: "success", SOURCE: "commit-1" });
  assert.deepEqual(run(cleanUp), []);
});

// GitHub skips push and pull_request when the last commit says [skip ci], and no other event.
test("the clean-up runs also after a commit that skips the checks", () => {
  const events = workflow.split("\non:\n")[1].split("\npermissions:")[0];
  assert.match(events, /pull_request_target:\n {4}types: \[unlabeled, closed\]/);
  const [, remove] = workflow.split("\n  remove:\n");
  assert.match(remove, /^ {4}if: >-\n(?: {6}.+\n)* {6}github\.event_name == 'pull_request_target'/);
  assert.doesNotMatch(workflow, /actions\/checkout/, "runs no code from the pull request");
});
