import { afterEach, beforeEach, expect, it, vi } from "vitest";

import type { Message } from "./protocol";

const mocks = vi.hoisted(() => ({ readPack: vi.fn(), prepareSpeech: vi.fn() }));
vi.mock("./assets", () => ({ readPack: mocks.readPack }));
vi.mock("./runtime", () => ({ prepareSpeech: mocks.prepareSpeech }));
const post = vi.fn();
const target = { postMessage: post, onmessage: (_event: { data: Message }) => {} };
const line = { role: "lead", energy: "normal", text: "Runner at second." } as const;

beforeEach(async () => {
  vi.resetAllMocks();
  vi.resetModules();
  vi.stubGlobal("caches", { open: vi.fn() });
  vi.stubGlobal("self", target);
  await import("./voiceWorker");
});
afterEach(() => {
  vi.unstubAllGlobals();
});

it("reports startup progress, sends audio by transfer, and can drop just one failed turn", async () => {
  const samples = new Float32Array(7000);
  const speak = vi
    .fn()
    .mockRejectedValueOnce(new Error("bad reading"))
    .mockResolvedValueOnce(samples);
  mocks.prepareSpeech.mockResolvedValue(speak);
  mocks.readPack.mockImplementation((_files, { progress }) => {
    progress(42);
    return {};
  });
  await target.onmessage({ data: { type: "open", download: true } });
  expect(post).toHaveBeenCalledWith({ type: "progress", percent: 42 }, []);
  expect(post).toHaveBeenCalledWith({ type: "ready" }, []);
  await target.onmessage({ data: { type: "render", id: 1, line } });
  expect(post).toHaveBeenCalledWith({ type: "result", id: 1 }, []);
  await target.onmessage({ data: { type: "render", id: 2, line } });
  expect(post).toHaveBeenCalledWith({ type: "result", id: 2, samples }, [samples.buffer]);
});

it.each([
  [new DOMException("quota", "QuotaExceededError"), "storage"],
  [new Error("offline"), "unavailable"],
])("reports a startup error to the player without exposing game content", async (error, reason) => {
  mocks.readPack.mockRejectedValue(error);
  await target.onmessage({ data: { type: "open", download: false } });
  expect(post).toHaveBeenCalledWith({ type: "failed", reason }, []);
});
