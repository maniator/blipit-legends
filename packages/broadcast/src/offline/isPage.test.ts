import { describe, expect, it } from "vitest";

import { neverAPage } from "./isPage";

const answer = (type: string, status = 200) =>
  new Response("x", { status, headers: { "content-type": type } });

describe("the app's page answered in place of a 3D file", () => {
  const page = answer("text/html; charset=utf-8");
  const code = answer("text/javascript");

  it("is never saved", async () => {
    expect(await neverAPage.cacheWillUpdate({ response: page })).toBeNull();
    expect(await neverAPage.cacheWillUpdate({ response: answer("text/plain", 404) })).toBeNull();
    expect(await neverAPage.cacheWillUpdate({ response: code })).toBe(code);
  });

  it("counts as missing if an earlier version saved it", async () => {
    expect(await neverAPage.cachedResponseWillBeUsed({ cachedResponse: page })).toBeNull();
    expect(await neverAPage.cachedResponseWillBeUsed({})).toBeNull();
    expect(await neverAPage.cachedResponseWillBeUsed({ cachedResponse: code })).toBe(code);
  });
});
