import { describe, expect, it } from "vitest";

import { isDocsOnly, isDocument } from "../../scripts/docs-only.mjs";

const TESTS = import.meta.glob<string>(
  [
    "../**/*.{test,testHelper}.{ts,tsx}",
    "../test/**/*.{ts,tsx}",
    "../../{packages/*/src,scripts}/**/*.test.ts",
    "../../e2e/**/*.ts",
    "!./docs-only.test.ts",
    // Its files are made up.
    "!./release.test.ts",
  ],
  { query: "?raw", import: "default", eager: true },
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
    [".github/workflows/ci.yml"],
    ["e2e/tests/smoke.spec.ts"],
    ["scripts/docs-only.mjs"],
  ])("%s is not", (file) => {
    expect(isDocument(file)).toBe(false);
  });

  it("needs every file to be a document, and at least one", () => {
    expect(isDocsOnly(["README.md", "docs/architecture.md"])).toBe(true);
    expect(isDocsOnly(["README.md", "src/index.tsx"])).toBe(false);
    expect(isDocsOnly([])).toBe(false);
  });

  it("runs everything for a document that a test names", () => {
    const PATHS =
      /["'`](?:\.{1,2}\/)*((?:docs|_bmad|_bmad-output|\.agents|\.claude|\.github)\/[^"'`\s]+|(?:packages\/[\w-]+|help-site)\/(?:README\.md|docs\/[^"'`\s]+)|[\w-]+\.md)["'`]/g;
    const named = Object.entries(TESTS).flatMap(([test, source]) =>
      [...source.matchAll(PATHS)].map(([, file]) => `${file} in ${test}`),
    );
    expect(named).toContainEqual(expect.stringMatching(/^docs\/broadcast\/assets\.md in /));
    expect(named.filter((entry) => isDocument(entry.split(" in ")[0]))).toEqual([]);
  });
});
