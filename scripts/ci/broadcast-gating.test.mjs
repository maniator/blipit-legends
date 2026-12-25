import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));
const workflows = join(root, ".github/workflows");
const workflow = readFileSync(join(workflows, "ci.yml"), "utf8");

const scriptAfter = (name) => {
  const section = workflow.split(`      - name: ${name}\n`)[1];
  assert.ok(section, `missing step: ${name}`);
  const match = section.match(/        run: \|\n((?:          .*\n)+)/);
  assert.ok(match, `missing script: ${name}`);
  return match[1].replace(/^          /gm, "");
};

const run = (script, env) => {
  const result = spawnSync("bash", ["-e", "-c", script], {
    encoding: "utf8",
    env: { ...process.env, ...env },
  });
  assert.ifError(result.error);
  return result;
};

test("broadcast selection runs for missing or matching package filters", () => {
  const script = scriptAfter("Select broadcast tests");
  const dir = mkdtempSync(join(tmpdir(), "broadcast-gating-"));
  try {
    for (const [packages, expected] of [
      ["", "true"],
      ["none", "false"],
      ["--filter=@blipit/league", "false"],
      ["--filter=@blipit/league --filter=@blipit/broadcast", "true"],
      ["--filter=@blipit/broadcast-extra", "false"],
    ]) {
      const output = join(dir, `${expected}-${packages.length}`);
      const result = run(script, { PACKAGES: packages, GITHUB_OUTPUT: output });
      assert.equal(result.status, 0, result.stderr);
      assert.equal(readFileSync(output, "utf8").trim(), `needed=${expected}`);
    }
  } finally {
    rmSync(dir, { recursive: true });
  }
});

test("required build accepts only expected broadcast skips", () => {
  assert.match(
    workflow,
    /needs: \[select-broadcast\]\s+if: needs\.select-broadcast\.outputs\.needed == 'true'/,
  );
  assert.match(workflow, /needs: \[select-broadcast, broadcast\]/);
  const script = scriptAfter("The tests and the build have passed");
  const good = { UNIT: "success", PACKAGES: "success", SELECTION: "success" };
  for (const [overrides, success] of [
    [{ BROADCAST_NEEDED: "true", BROADCAST: "success", BROADCAST_COVERAGE: "success" }, true],
    [{ BROADCAST_NEEDED: "false", BROADCAST: "skipped", BROADCAST_COVERAGE: "skipped" }, true],
    [{ BROADCAST_NEEDED: "true", BROADCAST: "skipped", BROADCAST_COVERAGE: "skipped" }, false],
    [{ BROADCAST_NEEDED: "true", BROADCAST: "success", BROADCAST_COVERAGE: "failure" }, false],
    [{ BROADCAST_NEEDED: "false", BROADCAST: "failure", BROADCAST_COVERAGE: "skipped" }, false],
    [{ BROADCAST_NEEDED: "", BROADCAST: "skipped", BROADCAST_COVERAGE: "skipped" }, false],
    [
      {
        UNIT: "failure",
        BROADCAST_NEEDED: "false",
        BROADCAST: "skipped",
        BROADCAST_COVERAGE: "skipped",
      },
      false,
    ],
    [
      {
        SELECTION: "failure",
        BROADCAST_NEEDED: "false",
        BROADCAST: "skipped",
        BROADCAST_COVERAGE: "skipped",
      },
      false,
    ],
  ]) {
    const result = run(script, { ...good, ...overrides });
    assert.equal(result.status === 0, success, JSON.stringify(overrides));
  }
});

// GitHub knows a required check by its name alone. A second job of that name counts for it, also
// when it is skipped, and the pull request then merges without waiting for the tests.
test("no other workflow has a job with the name of the required build", () => {
  const files = readdirSync(workflows).filter((file) =>
    /^  build:|^    name: ["']?build["']?$/m.test(readFileSync(join(workflows, file), "utf8")),
  );
  assert.deepEqual(files, ["ci.yml"]);
});
