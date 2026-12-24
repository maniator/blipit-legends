import { describe, expect, it } from "vitest";

import { isDocument, whatToCheck, withUsers } from "../../scripts/what-to-check.mjs";

const TESTS = import.meta.glob<string>(
  [
    "../**/*.{test,testHelper}.{ts,tsx}",
    "../test/**/*.{ts,tsx}",
    "../../{packages/*/src,scripts}/**/*.test.ts",
    "../../e2e/**/*.ts",
    "!./what-to-check.test.ts",
    // Its files are made up.
    "!./release.test.ts",
  ],
  { query: "?raw", import: "default", eager: true },
);

const PACKAGE_FILES = import.meta.glob<string>(
  ["../../packages/*/*.{ts,json}", "../../packages/*/src/**/*.ts"],
  {
    query: "?raw",
    import: "default",
    eager: true,
  },
);

describe("documents-only pull requests", () => {
  it.each([
    ["README.md"],
    ["docs/architecture.md"],
    ["docs/broadcast/regressions.md"],
    ["e2e/README.md"],
    ["packages/engine/README.md"],
    ["packages/league/docs/seasons.md"],
    ["help-site/README.md"],
    ["_bmad-output/implementation-artifacts/sprint-status.yaml"],
    [".agents/skills/bmad-code-review/SKILL.md"],
    [".github/docs/qa-2026-03-10/home.png"],
  ])("%s is a document", (file) => {
    expect(isDocument(file)).toBe(true);
  });

  it.each([
    ["src/index.tsx"],
    ["packages/scene3d/src/motion/recorded/LICENSES.md"],
    ["help-site/src/content/docs/saves.mdx"],
    ["help-site/src/content/docs/README.md"],
    ["packages/engine/src/README.md"],
    ["packages/engine/package.json"],
    ["docs/broadcast/assets.md"],
    ["package.json"],
    [".github/ISSUE_TEMPLATE/bug_report.yml"],
    [".github/workflows/ci.yml"],
    ["e2e/tests/smoke.spec.ts"],
    ["scripts/what-to-check.mjs"],
  ])("%s is not", (file) => {
    expect(isDocument(file)).toBe(false);
  });

  it("needs every file to be a document, and at least one", () => {
    expect(whatToCheck(["README.md", "docs/architecture.md"]).docsOnly).toBe(true);
    expect(whatToCheck(["README.md", "src/index.tsx"]).docsOnly).toBe(false);
    expect(whatToCheck([]).docsOnly).toBe(false);
  });

  it("runs everything for a document that a test names", () => {
    const PATHS =
      /["'`](?:\.{1,2}\/)*((?:docs|_bmad|_bmad-output|\.agents|\.claude|\.github)\/[^"'`\s]+|(?:packages\/[\w-]+|help-site)\/(?:README\.md|docs\/[^"'`\s]+)|[\w-]+\.md)["'`]/g;
    const named = Object.entries(TESTS).flatMap(([test, source]) =>
      [...source.matchAll(PATHS)].map(([, file]) => `${file} in ${test}`),
    );
    expect(named).toContainEqual(expect.stringMatching(/^docs\/broadcast\/assets\.md in /));
    // A name without an extension is a folder, of which a test may read every file.
    const covers = (name: string) => isDocument(/\.\w+$/.test(name) ? name : `${name}/file.yml`);
    expect(named).toContainEqual(expect.stringMatching(/^\.github\/ISSUE_TEMPLATE in /));
    expect(named.filter((entry) => covers(entry.split(" in ")[0]))).toEqual([]);
  });
});

describe("checks by what changed", () => {
  // Not spelled out, so that a new package needs no change here.
  const ALL = whatToCheck([]).packages;

  it.each([
    // A package, its tests, and the parts of it that a test may read without importing them.
    [["packages/engine/src/index.ts"], ["broadcast", "engine"], "changed", true],
    [["packages/scene3d/src/motion/recorded/run.json"], ["broadcast", "scene3d"], "changed", true],
    [["packages/engine/src/index.test.ts"], ["engine"], "none", false],
    [
      ["packages/scene3d/src/motion/some.testHelper.ts"],
      ["broadcast", "scene3d"],
      "changed",
      false,
    ],
    [["packages/engine/vitest.config.ts"], ["engine"], "none", false],
    [
      ["packages/scene3d/public/broadcast/ballpark/crowd.bin"],
      ["broadcast", "scene3d"],
      "all",
      true,
    ],
    [["packages/league/package.json"], withUsers("league"), "all", true],
    [
      ["packages/engine/src/index.ts", "packages/scene3d/src/motion/vec.ts"],
      ["broadcast", "engine", "scene3d"],
      "changed",
      true,
    ],
    // The app.
    [["src/index.tsx"], ["broadcast"], "all", true],
    [["src/router.test.tsx"], [], "all", false],
    [[".github/ISSUE_TEMPLATE/bug_report.yml"], [], "all", false],
    [["public/manifest.webmanifest"], [], "all", true],
    [["public/broadcast/audio/call.mp3"], ["broadcast"], "all", true],
    [
      ["src/index.tsx", "packages/engine/src/index.ts", "README.md"],
      ["broadcast", "engine"],
      "all",
      true,
    ],
    // Around the app.
    [["e2e/tests/smoke.spec.ts"], [], "none", true],
    [["help-site/src/content/docs/saves.mdx"], [], "none", true],
    [["README.md"], [], "none", false],
    // Shared files, a package that is gone, and nothing to go by.
    [["e2e/fixtures/sample-save.json"], ALL, "all", true],
    [["yarn.lock"], ALL, "all", true],
    [[".github/workflows/ci.yml"], ALL, "all", true],
    [["scripts/what-to-check.mjs"], ALL, "all", true],
    [["packages/gone/src/index.ts"], ALL, "all", true],
    [["a-new-folder/file.ts"], ALL, "all", true],
    [[], ALL, "all", true],
  ])("%j", (files, packages, unit, browser) => {
    const checked = whatToCheck(files);
    expect({ ...checked, packages: [...checked.packages].sort() }).toMatchObject({
      packages: [...packages].sort(),
      unit,
      browser,
    });
  });

  it("knows every package, and that the 3D package uses the league's", () => {
    expect(ALL).toEqual(expect.arrayContaining(["engine", "league", "scene3d"]));
    expect(withUsers("league")).toContain("scene3d");
  });

  it("finds the packages that use a package, also through another one", () => {
    const manifests = {
      engine: { name: "@x/engine" },
      league: { name: "@x/league" },
      storage: { name: "@x/storage", dependencies: { "@x/league": "workspace:*" } },
      screens: { name: "@x/screens", devDependencies: { "@x/storage": "workspace:*" } },
    };
    expect(withUsers("league", manifests)).toEqual(["league", "storage", "screens"]);
    expect(withUsers("engine", manifests)).toEqual(["engine"]);
  });

  // The files that a pull request can change without running the unit tests that use them.
  it("no unit test uses browser tests or the help site, or reads a package's code as a file", () => {
    const READS =
      /["'`][^"'`\n]*\b(?:e2e\/(?:tests|utils)|help-site|packages\/[^"'`\n/]+\/src)\b[^"'`\n]*["'`]|["'`]@blipit\/[^"'`\n]*\.test["'`]/g;
    const found = Object.entries(TESTS)
      .filter(([file]) => /^\.\.?\//.test(file) && !/^\.\.\/\.\.\/(e2e|packages)\//.test(file))
      .flatMap(([file, source]) =>
        [...source.matchAll(READS)].map(([text]) => `${text} in ${file}`),
      );
    expect(found).toEqual([]);
  });

  it("no package runtime code uses files from outside it", () => {
    const outside = (file: string, source: string) => {
      const inside = file.split("/").length - 5;
      return [...source.matchAll(/["'`]((?:\.\.\/)+)[^"'`\n]*["'`]/g)]
        .filter(([, up]) => up.length / 3 > inside)
        .map(([text]) => `${text} in ${file}`);
    };
    const engine = "../../packages/engine/src/index.ts";
    expect(outside(engine, 'import "../../league/src/index";')).toHaveLength(1);
    expect(outside(engine, 'import "../takeTurn";')).toEqual([]);

    const isRuntime = (file: string) =>
      /\/src\/.*\.ts$/.test(file) && !/\.test(?:Helper)?\.ts$/.test(file);
    const found = Object.entries(PACKAGE_FILES)
      .filter(([file]) => isRuntime(file))
      .flatMap(([file, source]) => outside(file, source));
    expect(Object.keys(PACKAGE_FILES).length).toBeGreaterThan(100);
    expect(found).toEqual([]);
  });

  it("a package names every other package it imports in its package.json", () => {
    const missing = Object.entries(PACKAGE_FILES).flatMap(([file, source]) => {
      const user = file.split("/")[3];
      return [...source.matchAll(/["'`]@blipit\/([\w-]+)/g)]
        .filter(([, used]) => !withUsers(used).includes(user))
        .map(([, used]) => `${used} in ${file}`);
    });
    expect(missing).toEqual([]);
  });
});
