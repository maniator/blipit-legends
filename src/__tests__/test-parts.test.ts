import { describe, expect, it } from "vitest";

import { deal, listTests } from "../../scripts/browser-tests.mjs";
import long from "../../scripts/long-unit-tests.json";
import { split, vitestArguments } from "../../scripts/unit-tests.mjs";

const SPECS = import.meta.glob<string>("../../e2e/tests/**/*.spec.ts", {
  query: "?raw",
  import: "default",
  eager: true,
});

const LONG = { "src/a.test.ts": 50, "src/b.test.ts": 40, "src/c.test.ts": 30, "src/d.test.ts": 5 };

describe("the unit tests in parts", () => {
  it("puts every long file in one part, and makes the parts about equally long", () => {
    expect(split(LONG, 3)).toEqual([
      ["src/a.test.ts"],
      ["src/b.test.ts"],
      ["src/c.test.ts", "src/d.test.ts"],
    ]);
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

  it("lists long files of the app only, because the parts exclude them from its folder", () => {
    expect(Object.keys(long).filter((file) => !file.startsWith("src/"))).toEqual([]);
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

  it("has no tests that must stay together, which dealing would separate", () => {
    const together = Object.entries(SPECS).filter(([, code]) => /["']serial["']/.test(code));
    // Neither of these runs in the parts.
    expect(
      together.map(([file]) => file).filter((file) => !/broadcast|take-screenshots/.test(file)),
    ).toEqual([]);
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
