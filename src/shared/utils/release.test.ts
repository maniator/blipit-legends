import { afterEach, expect, it, vi } from "vitest";

import { newerRelease, runningVersion } from "./release";

afterEach(() => vi.unstubAllGlobals());

it("shows players the number, and the commit too on trial sites", () => {
  expect(runningVersion("blipit.net")).toMatch(/^\d+\.\d+\.\d+$/);
  expect(runningVersion("staging.blipit.net")).toMatch(/^\d+\.\d+\.\d+ \(\w+\)$/);
  expect(runningVersion("blipit-legends-abc.vercel.app")).toContain("(");
});

it.each([
  [
    "a release",
    () => Response.json({ version: "1.2.0", sha: "abc1234", notes: ["New bats."] }),
    { version: "1.2.0", sha: "abc1234", notes: ["New bats."] },
  ],
  [
    "another build of the running version",
    () => Response.json({ version: "1.1.0", sha: "abc1234", notes: ["New bats."] }),
    null,
  ],
  [
    "an older release that was put back",
    () => Response.json({ version: "1.0.9", sha: "abc1234", notes: ["New bats."] }),
    null,
  ],
  ["a file without notes", () => Response.json({ version: "1.2.0", sha: "abc1234" }), null],
  ["the game's page instead", () => new Response("<!doctype html>"), null],
  ["no connection", () => Promise.reject(new TypeError("Failed to fetch")), null],
])("reads %s", async (_what, answer, expected) => {
  vi.stubGlobal("fetch", vi.fn(answer));
  expect(await newerRelease("1.1.0")).toEqual(expected);
});
