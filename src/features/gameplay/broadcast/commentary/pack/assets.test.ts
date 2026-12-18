import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { readPack, type Resource } from "./assets";

const bytes = new TextEncoder().encode("abc");
const sample: Resource = {
  url: "https://test.example.org/speech.bin",
  bytes: 3,
  sha256: "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
};
const progress = vi.fn();
const fetcher = vi.fn();
const put = vi.fn();
const match = vi.fn();
const cache = { put, match };
const open = (download = false) => readPack({ model: sample }, { cache, download, progress });

beforeEach(() => {
  vi.resetAllMocks();
  vi.stubGlobal("fetch", fetcher);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it("refuses an implicit model download, including after storage eviction", async () => {
  await expect(open()).rejects.toThrow();
  expect(fetcher).not.toHaveBeenCalled();
  expect(put).not.toHaveBeenCalled();
});

it("loads a verified warm pack without network or cache writes", async () => {
  match.mockResolvedValue(new Response(bytes));
  const pack = await open();
  expect([...new Uint8Array(pack.model)]).toEqual([...bytes]);
  expect(fetcher).not.toHaveBeenCalled();
  expect(put).not.toHaveBeenCalled();
});

it("installs only after consent and streams bounded progress without sending credentials", async () => {
  fetcher.mockResolvedValue(new Response(bytes));
  const pack = await open(true);
  expect([...new Uint8Array(pack.model)]).toEqual([...bytes]);
  expect(fetcher).toHaveBeenCalledWith(
    sample.url,
    expect.objectContaining({
      credentials: "omit",
      referrerPolicy: "no-referrer",
      cache: "no-store",
    }),
  );
  expect(progress).toHaveBeenLastCalledWith(100);
  expect(put).toHaveBeenCalledTimes(1);
  expect(await put.mock.calls[0][1].text()).toEqual("abc");
});

it.each(["ab", "abcd", "xyz", ""])(
  "rejects damaged bytes (%s) both online and offline",
  async (bad) => {
    match.mockResolvedValue(new Response(bad));
    await expect(open()).rejects.toThrow();
    expect(fetcher).not.toHaveBeenCalled();
    match.mockResolvedValue(undefined);
    fetcher.mockResolvedValue(new Response(bad));
    await expect(open(true)).rejects.toThrow();
    expect(put).not.toHaveBeenCalled();
  },
);

it("rejects partial content, fallback HTML and a full cache", async () => {
  for (const response of [
    new Response(bytes, { status: 206 }),
    new Response(bytes, { headers: { "content-type": "text/html" } }),
  ]) {
    fetcher.mockResolvedValueOnce(response);
    await expect(open(true)).rejects.toThrow();
  }
  expect(put).not.toHaveBeenCalled();
  fetcher.mockResolvedValueOnce(new Response(bytes));
  put.mockRejectedValueOnce(new Error("Quota"));
  await expect(open(true)).rejects.toThrow("Quota");
});

it("repairs a corrupt cached file only on an explicit retry", async () => {
  match.mockResolvedValue(new Response("bad"));
  fetcher.mockResolvedValue(new Response(bytes));
  await open(true);
  expect(put).toHaveBeenCalledOnce();
  expect(progress).toHaveBeenLastCalledWith(100);
});
