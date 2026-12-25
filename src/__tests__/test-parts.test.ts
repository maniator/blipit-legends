import { describe, expect, it } from "vitest";

import { vitestArguments as broadcastArguments } from "../../scripts/broadcast-tests.mjs";
import { deal, listTests } from "../../scripts/browser-tests.mjs";
import long from "../../scripts/long-unit-tests.json";
import { split, vitestArguments } from "../../scripts/unit-tests.mjs";

const LONG = { "src/a.test.ts": 50, "src/b.test.ts": 40, "src/c.test.ts": 30, "src/d.test.ts": 5 };

describe("the unit tests in parts", () => {
  it("puts every long file in one part, and makes the parts about equally long", () => {
    expect(split(LONG, 3)).toEqual([
      ["src/a.test.ts"],
      ["src/b.test.ts"],
      ["src/c.test.ts", "src/d.test.ts"],
    ]);
  });

  describe("the broadcast unit tests in parts", () => {
    const broadcastLong = {
      "src/a.test.ts": 50,
      "src/b.test.ts": 40,
      "src/c.test.ts": 30,
    };

    it("excludes every long package test from coverage", () => {
      expect(broadcastArguments(["counted"], broadcastLong)).toEqual([
        "run",
        "--coverage",
        "--exclude=src/a.test.ts",
        "--exclude=src/b.test.ts",
        "--exclude=src/c.test.ts",
      ]);
    });

    it("balances long package tests", () => {
      expect(broadcastArguments(["long", "2/3"], broadcastLong)).toEqual(["run", "src/b.test.ts"]);
    });

    it("allows coverage options shared by counted and long shards", () => {
      expect(broadcastArguments(["counted", "--coverage"], {})).toEqual(["run", "--coverage"]);
      expect(broadcastArguments(["long", "1/3", "--coverage"], broadcastLong)).toEqual([
        "run",
        "src/a.test.ts",
        "--coverage",
      ]);
    });

    it("runs each long package file once across eighteen shards", () => {
      const listed = Object.fromEntries(
        Object.entries(long)
          .filter(([file]) => file.startsWith("packages/broadcast/"))
          .map(([file, seconds]) => [file.slice("packages/broadcast/".length), seconds]),
      );
      const parts = Array.from({ length: 18 }, (_, index) =>
        broadcastArguments(["long", `${index + 1}/18`], listed),
      );
      expect(parts.every(Boolean)).toBe(true);
      expect(
        parts
          .filter(Boolean)
          .flatMap((args) => args?.slice(1) ?? [])
          .sort(),
      ).toEqual(Object.keys(listed).sort());
      const totals = parts
        .filter(Boolean)
        .map((args) => (args ?? []).slice(1).reduce((sum, file) => sum + listed[file], 0));
      const slowest = Math.max(...totals);
      const fastest = Math.min(...totals);
      // One file can force a part longer than the others. Past a fifth, split that file
      // or add a part: the pull request waits for the slowest one.
      expect(slowest).toBeLessThanOrEqual(fastest * 1.2);
    });

    it("refuses an invalid package test part", () => {
      expect(() => broadcastArguments(["long", "3/2"], broadcastLong)).toThrow(/which part/);
    });
  });

  it("counts the coverage of all the others", () => {
    expect(vitestArguments(["counted", "--reporter=dot"], { "src/a.test.ts": 50 })).toEqual([
      "run",
      "--coverage",
      "--exclude=a.test.ts",
      "--reporter=dot",
    ]);
  });

  it("counts no coverage when only some tests run", () => {
    expect(vitestArguments(["counted", "--changed=HEAD^1"], {})).toEqual([
      "run",
      "--changed=HEAD^1",
    ]);
  });

  it("runs a part of the long files", () => {
    expect(vitestArguments(["long", "3/3", "--changed=HEAD^1"], LONG)).toEqual([
      "run",
      "src/c.test.ts",
      "src/d.test.ts",
      "--changed=HEAD^1",
    ]);
  });

  it("uses only long files of the app, because counted tests run from the app root", () => {
    const appLong = Object.keys(long).filter((file) => file.startsWith("src/"));
    const counted = vitestArguments(["counted"], long) ?? [];
    const excluded = counted.filter((arg) => arg.startsWith("--exclude="));
    expect(excluded).toHaveLength(appLong.length);
    expect(excluded.some((arg) => arg.includes("packages/broadcast/"))).toBe(false);
  });

  it("runs nothing, rather than everything, for a part without files", () => {
    expect(vitestArguments(["long", "2/2"], { "src/a.test.ts": 50 })).toBeNull();
  });

  it.each([[[]], [["long"]], [["long", "4/3"]], [["long", "0/3"]], [["counts"]]])(
    "refuses %j",
    (args) => {
      expect(() => vitestArguments(args, LONG)).toThrow(/which part/);
    },
  );
});

describe("the browser tests in parts", () => {
  const spec = (title: string, ...projects: string[]) => ({
    title,
    file: "home.spec.ts",
    tests: projects.map((projectName) => ({ projectName })),
  });
  const report = (title: string) => ({
    suites: [
      {
        title: "home.spec.ts",
        file: "home.spec.ts",
        specs: [spec(title, "desktop", "tablet")],
        suites: [{ title: "Home", file: "home.spec.ts", specs: [spec("starts", "desktop")] }],
      },
    ],
  });

  it("names every test as Playwright's test list does", () => {
    expect(listTests(report("opens"))).toEqual([
      "[desktop] › home.spec.ts › Home › starts",
      "[desktop] › home.spec.ts › opens",
      "[tablet] › home.spec.ts › opens",
    ]);
  });

  it.each(["a › b", " a", "a\nb"])("refuses a name that Playwright would not find: %j", (title) => {
    expect(() => listTests(report(title))).toThrow(/can't find/);
  });

  it("leaves out a group without a name, as Playwright does", () => {
    const group = { title: "", file: "home.spec.ts", specs: [spec("starts", "desktop")] };
    expect(
      listTests({ suites: [{ title: "home.spec.ts", file: "home.spec.ts", suites: [group] }] }),
    ).toEqual(["[desktop] › home.spec.ts › starts"]);
  });

  it("deals every test out once", () => {
    const tests = ["a", "b", "c", "d", "e"];
    const parts = ["1/3", "2/3", "3/3"].map((part) => deal(tests, part));
    expect(parts).toEqual([["a", "d"], ["b", "e"], ["c"]]);
  });

  it.each([undefined, "", "0/3", "4/3", "--project=desktop"])("refuses %j", (part) => {
    expect(() => deal(["a"], part)).toThrow(/which part/);
  });
});
