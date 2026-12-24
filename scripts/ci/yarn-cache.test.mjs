import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

import {
  cacheKey,
  cachePaths,
  dependencyFingerprint,
  runtimeEnvironment,
} from "../../.github/actions/yarn-install/cache-key.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const baseline = {
  dependencies: "lock-and-manifests",
  runtime: "host",
  immutable: "true",
  node: { version: "v24.1.0", abi: "137", platform: "linux", arch: "x64", glibc: "2.39" },
  yarn: "4.19.0",
  osRelease: "ubuntu-24.04",
  image: ["ubuntu24", "20261201.1"],
  env: {},
  config: [["nodeLinker", "node-modules"]],
};

test("exact compatible installs share a key, independent of job/shard/ref", () => {
  const first = cacheKey(baseline);
  assert.equal(first, cacheKey({ ...baseline }));
  assert.equal(first, cacheKey({ ...baseline, job: "lint", shard: 7, ref: "other" }));
  assert.notEqual(first, cacheKey({ ...baseline, immutable: "false" }));
  assert.throws(() => cacheKey({ ...baseline, dependencies: "" }), /empty/);
});

test("dependency, Yarn, native runtime and effective configuration changes invalidate", () => {
  for (const change of [
    { dependencies: "new-lock" },
    { yarn: "4.20.0" },
    { runtime: "mcr.microsoft.com/playwright:v1.58.2-noble", image: [] },
    { runtime: "mcr.microsoft.com/playwright:v1.59.0-noble", image: [] },
    { image: ["ubuntu24", "20261202.1"] },
    { osRelease: "ubuntu-26.04" },
    { config: [["enableScripts", true]] },
    { env: { NODE_ENV: "production" } },
    ...["version", "abi", "platform", "arch", "glibc"].map((field) => ({
      node: { ...baseline.node, [field]: "different" },
    })),
  ]) {
    assert.notEqual(
      cacheKey(baseline),
      cacheKey({ ...baseline, ...change }),
      JSON.stringify(change),
    );
  }
});

test("only install-relevant environment settings partition caches", () => {
  assert.deepEqual(
    runtimeEnvironment({
      GITHUB_REF: "refs/pull/1/merge",
      GITHUB_JOB: "unit",
      YARN_ENABLE_HARDENED_MODE: "1",
      YARN_ENABLE_IMMUTABLE_INSTALLS: "true",
      YARN_ENABLE_IMMUTABLE_CACHE: "false",
      NODE_ENV: "production",
      YARN_ENABLE_SCRIPTS: "true",
      npm_config_arch: "arm64",
    }),
    { NODE_ENV: "production", YARN_ENABLE_SCRIPTS: "true", npm_config_arch: "arm64" },
  );
});

test("cache paths cover Yarn workspace installs without duplicate nested archives", () => {
  assert.equal(
    cachePaths([".", "packages/one", "other/two"], ".yarn/install-state.gz"),
    "node_modules\npackages/one/node_modules\nother/two/node_modules\n.yarn/install-state.gz",
  );
  assert.equal(
    cachePaths([".", "node_modules/nested"], ".yarn/state.gz"),
    "node_modules\n.yarn/state.gz",
  );
  assert.throws(() => cachePaths(["../outside"], ".yarn/state.gz"), /inside/);
  assert.throws(() => cachePaths(["."], "../state.gz"), /inside/);
});

test("fingerprint covers every workspace/config; restored modules and app code don't affect it", () => {
  // Keep all scratch data in this worktree, never another checkout.
  const temporary = mkdtempSync(join(root, ".yarn-cache-test-"));
  const put = (path, content = "{}") => {
    const full = join(temporary, path);
    mkdirSync(join(full, ".."), { recursive: true });
    writeFileSync(full, content);
  };
  try {
    execFileSync("git", ["init", "--quiet"], { cwd: temporary });
    put(".gitignore", "node_modules/\n.yarn/install-state.gz\n");
    put("package.json");
    put("yarn.lock", "lock");
    put("packages/one/package.json");
    const original = dependencyFingerprint(temporary);
    put("node_modules/native/package.json");
    put("packages/one/node_modules/nested/package.json");
    put(".yarn/install-state.gz", "install-state");
    put("src/app.ts", "source change");
    assert.equal(original, dependencyFingerprint(temporary));
    for (const path of [
      "package.json",
      "packages/one/package.json",
      "packages/new/package.json",
      "yarn.lock",
      ".yarnrc.yml",
      ".npmrc",
      ".nvmrc",
      ".node-version",
      "yarn.config.cjs",
      ".yarn/releases/yarn.cjs",
      ".yarn/plugins/plugin.cjs",
      ".yarn/patches/native.patch",
      ".yarn/constraints.pro",
      ".github/actions/yarn-install/action.yml",
    ]) {
      const before = dependencyFingerprint(temporary);
      put(path, "changed");
      assert.notEqual(before, dependencyFingerprint(temporary), path);
    }
    execFileSync("git", ["add", "packages/one/package.json"], { cwd: temporary });
    const beforeDelete = dependencyFingerprint(temporary);
    rmSync(join(temporary, "packages/one/package.json"));
    assert.notEqual(beforeDelete, dependencyFingerprint(temporary));
    // Copilot repair changes the key, so the before/after save guard rejects it.
    const beforeRepair = dependencyFingerprint(temporary);
    put("yarn.lock", "repaired");
    assert.notEqual(beforeRepair, dependencyFingerprint(temporary));
  } finally {
    rmSync(temporary, { recursive: true, force: true });
  }
});

test("every dependency-installing workflow uses the helper and container image matches", () => {
  const counts = {
    "ci.yml": 2,
    "copilot-setup-steps.yml": 1,
    "lint.yml": 1,
    "photo-booth.yml": 1,
    "playwright-3d.yml": 2,
    "playwright-e2e.yml": 2,
    "update-visual-snapshots.yml": 1,
    "release-pr.yml": 1,
  };
  for (const file of readdirSync(join(root, ".github/workflows"))) {
    if (!/\.ya?ml$/.test(file)) continue;
    const text = readFileSync(join(root, ".github/workflows", file), "utf8");
    assert.doesNotMatch(text, /run:\s*yarn install|cache:\s*["']?yarn/);
    assert.equal(
      (text.match(/uses: \.\/\.github\/actions\/yarn-install/g) ?? []).length,
      counts[file] ?? 0,
      file,
    );
    for (const job of text.split(/^  [\w-]+:\s*$/m).slice(1)) {
      const image = job.match(/^\s+image: (.+)$/m)?.[1];
      const runtime = job.match(/^\s+runtime: (.+)$/m)?.[1];
      assert.equal(runtime, image, `${file}: cache runtime must track container image`);
    }
  }
  const lint = readFileSync(join(root, ".github/workflows/lint.yml"), "utf8");
  assert.match(lint, /validate: "true"/);
  const copilot = readFileSync(join(root, ".github/workflows/copilot-setup-steps.yml"), "utf8");
  assert.doesNotMatch(copilot, /^\s+container:/m);
  assert.match(copilot, /immutable: "false"/);
});

test("exact-hit skipping, validation, workspace state, and save timing remain explicit", () => {
  const action = readFileSync(
    join(root, ".github/actions/yarn-install/action.yml"),
    "utf8",
  ).replace(/\r\n/g, "\n");
  assert.doesNotMatch(action, /^\s+restore-keys:/m);
  assert.match(
    action,
    /if: steps\.cache\.outputs\.cache-hit != 'true' && inputs\.validate != 'true'/,
  );
  assert.match(action, /if: inputs\.validate == 'true'/);
  assert.match(action, /run: yarn install --immutable/);
  assert.match(action, /YARN_ENABLE_HARDENED_MODE: "1"/);
  assert.equal((action.match(/path: \$\{\{ steps\.before\.outputs\.paths \}\}/g) ?? []).length, 2);
  assert.match(action, /steps\.before\.outputs\.key == steps\.after\.outputs\.key/);
  assert.ok(
    action.indexOf("actions/cache/restore@v4") < action.indexOf("yarn install --immutable"),
  );
  assert.ok(action.indexOf("yarn install --immutable") < action.indexOf("actions/cache/save@v4"));
});
