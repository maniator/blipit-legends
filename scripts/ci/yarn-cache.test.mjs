import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../", import.meta.url));

test("dependency-installing jobs use the cache with the right container image", () => {
  const counts = {
    "ci.yml": 2,
    "lint.yml": 1,
    "photo-booth.yml": 1,
    "playwright-3d.yml": 2,
    "playwright-e2e.yml": 2,
    "release-pr.yml": 1,
    "update-visual-snapshots.yml": 1,
  };
  for (const file of readdirSync(join(root, ".github/workflows"))) {
    if (!/\.ya?ml$/.test(file)) continue;
    const text = readFileSync(join(root, ".github/workflows", file), "utf8");
    if (file !== "copilot-setup-steps.yml") {
      assert.doesNotMatch(text, /run:\s*yarn install/);
    }
    assert.equal(
      (text.match(/uses: \.\/\.github\/actions\/yarn-install/g) ?? []).length,
      counts[file] ?? 0,
      file,
    );
    for (const job of text.split(/^  [\w-]+:\s*$/m).slice(1)) {
      assert.equal(
        job.match(/^\s+runtime: (.+)$/m)?.[1],
        job.match(/^\s+image: (.+)$/m)?.[1],
        `${file}: cache runtime must track the container image`,
      );
    }
  }
});

test("cache hits skip installs without bypassing lint or caching repaired lockfiles", () => {
  const action = readFileSync(join(root, ".github/actions/yarn-install/action.yml"), "utf8");
  assert.match(action, /uses: actions\/setup-node@v4[\s\S]*?cache: yarn/);
  assert.match(action, /mkdir -p "\$\(yarn config get cacheFolder\)"/);
  assert.match(
    action,
    /name: Cache Yarn packages\s+if: steps\.cache\.outputs\.cache-hit != 'true' \|\| inputs\.validate == 'true'\s+uses:/,
  );
  assert.match(action, /actions\/cache\/restore@v4/);
  assert.match(action, /actions\/cache\/save@v4/);
  assert.doesNotMatch(action, /^\s+restore-keys:/m);
  assert.match(action, /cache-hit != 'true' && inputs\.validate != 'true'/);
  assert.match(action, /YARN_ENABLE_HARDENED_MODE: "1"/);
  assert.match(
    action,
    /endsWith\(steps\.cache\.outputs\.cache-primary-key, steps\.after\.outputs\.hash\)/,
  );
  assert.match(action, /'!\*\*\/node_modules\/\*\*'/);
  assert.match(readFileSync(join(root, ".github/workflows/lint.yml"), "utf8"), /validate: "true"/);
});

test("Copilot setup installs without relying on a local action in the reviewed checkout", () => {
  const setup = readFileSync(join(root, ".github/workflows/copilot-setup-steps.yml"), "utf8");
  assert.match(setup, /run: yarn install --no-immutable/);
  assert.doesNotMatch(setup, /uses:\s+\.\/\.github\/actions\//);
});
