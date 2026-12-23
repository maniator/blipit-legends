import { describe, expect, it } from "vitest";

import {
  addRelease,
  type Change,
  compareVersions,
  decide,
  type Moment,
  nextVersion,
  type Note,
  problemsWith,
  reachesPlayers,
  readNote,
  releaseLines,
  withoutRelease,
} from "../../scripts/release";

const note = (level: Note["level"], ...lines: string[]): Note => ({
  file: `.changes/${level}.md`,
  level,
  lines,
});

describe("a change note", () => {
  it("has a level and lines for players", () => {
    expect(readNote("a.md", "---\nlevel: minor\n---\n\n- New bats.\n- New hats!\n")).toEqual({
      file: "a.md",
      level: "minor",
      lines: ["New bats.", "New hats!"],
    });
    expect(readNote("a.md", "---\r\nlevel: none\r\n---\r\n").lines).toEqual([]);
  });

  it.each([
    ["no level", "- New bats.\n", /start it with "level/],
    ["an unknown level", "---\nlevel: huge\n---\n- New bats.\n", /start it with "level/],
    ["no lines", "---\nlevel: patch\n---\n", /needs a line/],
    ["a line without a bullet", "---\nlevel: patch\n---\nNew bats.\n", /write each line/],
    ["a line without a period", "---\nlevel: patch\n---\n- New bats\n", /write each line/],
    ["lines nobody notices", "---\nlevel: none\n---\n- New bats.\n", /takes no lines/],
  ])("is refused with %s", (_what, text, problem) => {
    expect(() => readNote("a.md", text)).toThrow(problem);
  });
});

it("raises the version once, by the biggest change", () => {
  expect(nextVersion("1.2.3", [note("patch"), note("none")])).toBe("1.2.4");
  expect(nextVersion("1.2.3", [note("patch"), note("minor"), note("minor")])).toBe("1.3.0");
  expect(nextVersion("1.2.3", [note("minor"), note("major")])).toBe("2.0.0");
  expect(() => nextVersion("1.2.3", [note("none")])).toThrow(/asks for a release/);
});

it("puts 1.10.0 after 1.9.0", () => {
  expect(["1.10.0", "2.0.0", "1.9.0"].sort(compareVersions)).toEqual(["1.9.0", "1.10.0", "2.0.0"]);
  expect(compareVersions("1.0.0", "1.0.0")).toBe(0);
});

it("keeps every release's lines, the newest first", () => {
  const first = addRelease("# What's new\n\nIntro.\n", "1.1.0", [
    note("patch", "A fix."),
    note("minor", "New bats."),
  ]);
  const second = addRelease(first, "1.1.1", [note("patch", "Another fix.")]);
  expect(second).toBe(
    "# What's new\n\nIntro.\n\n## 1.1.1\n\n- Another fix.\n\n## 1.1.0\n\n- New bats.\n- A fix.\n",
  );
  expect(releaseLines(second, "1.1.0")).toBe("- New bats.\n- A fix.");
  expect(releaseLines(second, "1.1")).toBe("");
  expect(withoutRelease(second, "1.1.1")).toBe(first);
});

it("tells what players get from documents and tests", () => {
  const reach = ["src/index.tsx", "packages/engine/src/play.ts", "public/visits.js", "vercel.json"];
  reach.push("scripts/broadcast/voices/recorded/walt.json");
  const dont = [
    "docs/analytics.md",
    "src/sw.test.ts",
    "src/test/setup.ts",
    "packages/engine/README.md",
    "packages/engine/docs/play.md",
    ".github/workflows/ci.yml",
    "e2e/tests/home.spec.ts",
  ];
  expect(reach.filter(reachesPlayers)).toEqual(reach);
  expect(dont.filter(reachesPlayers)).toEqual([]);
});

describe("the check of a branch", () => {
  const change: Change = {
    files: ["src/index.tsx"],
    addedNotes: [".changes/claude-bats.md"],
    branch: "claude/bats",
    versionBefore: "1.1.0",
    version: "1.1.0",
    changelog: "## 1.2.0\n\n- Bats.\n",
  };

  it("asks for a note only when players get something else", () => {
    expect(problemsWith(change, [])).toEqual([]);
    expect(problemsWith({ ...change, addedNotes: [] }, [])).toEqual([
      expect.stringContaining("add .changes/claude-bats.md"),
    ]);
    expect(problemsWith({ ...change, addedNotes: [], files: ["docs/a.md"] }, [])).toEqual([]);
  });

  it("lets only a release change the version", () => {
    expect(problemsWith({ ...change, version: "1.2.0" }, [])).toHaveLength(1);
    const release = { ...change, branch: "release/1.2.0", version: "1.2.0", addedNotes: [] };
    expect(problemsWith(release, [note("none")])).toEqual([]);
    expect(problemsWith(release, [note("patch", "Late.")])).toEqual([
      expect.stringContaining(".changes/patch.md"),
    ]);
    expect(problemsWith({ ...release, version: "1.1.0" }, [])).not.toEqual([]);
    expect(problemsWith({ ...release, changelog: "" }, [])).toEqual([
      expect.stringContaining("no lines for 1.2.0"),
    ]);
  });

  it("lets a single fix leave master's notes waiting, but not its own", () => {
    const fix = { ...change, branch: "release/1.2.0", version: "1.2.0", addedNotes: [] };
    expect(problemsWith(fix, [], [note("minor", "Not ready.")])).toEqual([]);
    expect(problemsWith(fix, [], [note("patch", "Bats.")])).toEqual([
      expect.stringContaining("delete them: .changes/patch.md"),
    ]);
  });
});

describe("what goes live", () => {
  const merge: Moment = {
    isPush: true,
    version: "1.1.0",
    versionBefore: "1.1.0",
    released: ["1.0.1", "1.1.0"],
    taggedAt: "before the push",
    changelog: "## 1.1.0\n\n- Bats.\n\n## 1.0.1\n\n- The start.\n",
    waiting: [note("minor", "Not ready.")],
  };
  const release: Moment = {
    ...merge,
    version: "1.2.0",
    released: ["1.0.1", "1.1.0"],
    taggedAt: undefined,
    changelog: `## 1.2.0\n\n- Hats.\n\n${merge.changelog}`,
    waiting: [note("none")],
  };
  const byHand: Moment = { ...release, isPush: false, versionBefore: undefined };

  it("is a new version, from master or its own branch", () => {
    expect(decide(merge).isRelease).toBe(false);
    expect(decide(release).isRelease).toBe(true);
    expect(decide(byHand).isRelease).toBe(true);
  });

  it("is the same release when its run is repeated, unless a newer one is out", () => {
    const again: Moment = { ...release, taggedAt: "this commit", released: ["1.1.0", "1.2.0"] };
    expect(decide(again).isRelease).toBe(true);
    expect(() => decide({ ...again, released: ["1.2.0", "1.10.0"] })).toThrow("1.10.0 is out");
  });

  it("is nothing when the branch of a released fix is merged", () => {
    const merged: Moment = { ...release, taggedAt: "another commit" };
    expect(decide({ ...merged, released: ["1.1.0", "1.2.0"] }).isRelease).toBe(false);
  });

  it("is still the release when a later merge puts it right", () => {
    expect(decide({ ...release, versionBefore: "1.2.0" }).isRelease).toBe(true);
  });

  it.each<[string, Moment, string]>([
    ["work without its note in it", { ...release, waiting: merge.waiting }, "aren't in 1.2.0"],
    ["no lines for players", { ...release, changelog: merge.changelog }, "no lines for 1.2.0"],
    ["a number that was used", { ...release, taggedAt: "before the push" }, "never used again"],
    ["a branch without a new number", { ...byHand, taggedAt: "another commit" }, "out already"],
    ["a number that is too low", { ...byHand, released: ["1.3.0"] }, "Take a later number"],
    ["a released fix left out", { ...release, released: ["1.1.0", "1.1.1"] }, "lacks it"],
  ])("is never %s", (_what, moment, problem) => {
    expect(() => decide(moment)).toThrow(problem);
  });
});
