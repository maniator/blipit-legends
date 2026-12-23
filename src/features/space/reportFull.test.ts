import { afterEach, expect, it, vi } from "vitest";

import { keepInCache } from "@storage/deviceSpace";

import { reportFull } from "./reportFull";

afterEach(() => {
  delete window.blipitReport;
  vi.unstubAllGlobals();
});

it("reports once per kind, with only a rough size", async () => {
  const report = vi.fn();
  window.blipitReport = report as never;
  vi.stubGlobal("navigator", {
    onLine: true,
    storage: { estimate: async () => ({ usage: 47_123_456 }) },
  });
  const stop = reportFull();
  const full = { put: () => Promise.reject(new DOMException("", "QuotaExceededError")) };
  const fail = (what: "voices" | "announcers") =>
    keepInCache(full as unknown as Cache, "/a", new Response(), what).catch(() => undefined);
  await fail("voices");
  await fail("voices");
  await fail("announcers");
  await vi.waitFor(() => expect(report).toHaveBeenCalledTimes(2));
  expect(report.mock.calls.map(([name, details]) => [name, details])).toEqual([
    ["storage_full", { what: "voices", used_mb: 50 }],
    ["storage_full", { what: "announcers", used_mb: 50 }],
  ]);
  stop();
});
