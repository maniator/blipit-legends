import { afterEach, describe, expect, it, vi } from "vitest";

import { newsIn, type Release, releaseOnline, runningVersion } from "./release";

afterEach(() => vi.unstubAllGlobals());

it("shows players the number, and the commit too on trial sites", () => {
  expect(runningVersion("blipit.net")).toMatch(/^\d+\.\d+\.\d+$/);
  expect(runningVersion("staging.blipit.net")).toMatch(/^\d+\.\d+\.\d+ \(\w+\)$/);
  expect(runningVersion("blipit-legends-abc.vercel.app")).toContain("(");
});

const releases = [
  { version: "1.10.0", notes: ["Bats.", "Hats."] },
  { version: "1.9.1", notes: ["A fix."] },
  { version: "1.9.0", notes: ["Gloves."] },
];
const release: Release = { version: "1.10.0", sha: "abc1234", releases };

it.each([
  ["a release", () => Response.json(release), release],
  [
    "a file without news",
    () => Response.json({ version: "1.10.0", sha: "abc1234" }),
    { ...release, releases: [] },
  ],
  ["the game's page instead", () => new Response("<!doctype html>"), null],
  ["no connection", () => Promise.reject(new TypeError("Failed to fetch")), null],
])("reads %s", async (_what, answer, expected) => {
  vi.stubGlobal("fetch", vi.fn(answer));
  expect(await releaseOnline()).toEqual(expected);
});

describe("the news in a release", () => {
  it("covers the releases that were skipped, the newest first, three lines at most", () => {
    expect(newsIn(release, "1.9.1")).toEqual({
      version: "1.10.0",
      lines: ["Bats.", "Hats."],
      hasMore: false,
    });
    expect(newsIn(release, "1.8.0")).toEqual({
      version: "1.10.0",
      lines: ["Bats.", "Hats.", "A fix."],
      hasMore: true,
    });
  });

  it("is nothing for the same version, an older one that was put back, or an unknown one", () => {
    const nothing = { lines: [], hasMore: false };
    expect(newsIn(release, "1.10.0")).toEqual(nothing);
    expect(newsIn(release, "1.11.0")).toEqual(nothing);
    expect(newsIn(null)).toEqual(nothing);
  });
});
