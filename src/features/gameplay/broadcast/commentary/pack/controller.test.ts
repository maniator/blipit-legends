import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { neuralAvailable, prepareNeuralLine, tryNeuralLine } from "../neural";
import { currentPairing } from "../personalities";
import {
  awaitingAlternate,
  connectPack,
  downloadPack,
  packStatus,
  removePack,
  stopPack,
  subscribePack,
} from "./controller";
import { PACK_CACHE, type Reply, WORKER_CACHE } from "./protocol";

vi.mock("../voiceBank", () => ({ playSamples: vi.fn(() => () => {}) }));
class MockWorker {
  postMessage = vi.fn();
  terminate = vi.fn();
  onmessage?: (event: { data: Reply }) => void;
  onerror?: () => void;
  constructor() {
    workers.push(this);
  }
  reply(data: Reply) {
    this.onmessage?.({ data });
  }
}
const workers: MockWorker[] = [];
const has = vi.fn();
const drop = vi.fn();
const line = { role: "lead", energy: "calm", text: "One out." } as const;
const samples = new Float32Array(7200).fill(0.1);
let close: () => void;
const flush = () => vi.advanceTimersByTimeAsync(0);
beforeEach(() => {
  vi.useFakeTimers();
  vi.resetAllMocks();
  workers.length = 0;
  vi.stubGlobal("caches", { has, delete: drop });
  vi.stubGlobal("Worker", MockWorker);
});
afterEach(() => {
  close?.();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("requires consent, reports progress and rejects a late startup after cancellation", async () => {
  const watch = vi.fn();
  const unsubscribe = subscribePack(watch);
  close = connectPack("alternate");
  await flush();
  expect(packStatus().phase).toBe("available");
  expect(workers).toHaveLength(0);
  downloadPack();
  expect(awaitingAlternate()).toBe(true);
  const first = workers[0];
  expect(first.postMessage).toHaveBeenCalledExactlyOnceWith({ type: "open", download: true });
  first.reply({ type: "progress", percent: 41 });
  expect(packStatus()).toEqual({ phase: "downloading", percent: 41 });
  stopPack();
  expect(awaitingAlternate()).toBe(false);
  expect(first.terminate).toHaveBeenCalledOnce();
  first.reply({ type: "ready" });
  expect(neuralAvailable()).toBe(false);
  expect(currentPairing()).toBe("classic");
  expect(watch).toHaveBeenCalled();
  unsubscribe();
});

it("reopens a saved pack cache-only and discards skipped jobs before inference", async () => {
  has.mockResolvedValue(true);
  close = connectPack("alternate");
  await flush();
  const worker = workers[0];
  expect(worker.postMessage).toHaveBeenCalledWith({ type: "open", download: false });
  worker.reply({ type: "ready" });
  expect(neuralAvailable()).toBe(true);
  expect(currentPairing()).toBe("alternate");
  const skip = prepareNeuralLine(line);
  const dropNext = prepareNeuralLine({ ...line, text: "Two outs." });
  prepareNeuralLine({ ...line, pa: true });
  expect(worker.postMessage).toHaveBeenCalledTimes(2);
  const first = worker.postMessage.mock.calls[1][0];
  expect(first.line).toEqual({ ...line, pair: "alternate" });
  dropNext();
  skip();
  worker.reply({ type: "result", id: first.id, samples });
  const pa = worker.postMessage.mock.calls[2][0];
  expect(pa.line.pa).toBe(true);
  worker.reply({ type: "result", id: pa.id, samples });
  await flush();
  const delivery = { done: vi.fn(), volume: 1 };
  expect(tryNeuralLine(line, delivery)).toBeUndefined();
  expect(tryNeuralLine({ ...line, pa: true }, delivery)).toBeTypeOf("function");
  close();
  expect(neuralAvailable()).toBe(false);
  expect(currentPairing()).toBe("classic");
  expect(worker.terminate).toHaveBeenCalledOnce();
});

it("clears both dedicated caches and stops the worker after a quota failure", async () => {
  close = connectPack("classic");
  await flush();
  downloadPack();
  workers[0].reply({ type: "failed", reason: "storage" });
  expect(packStatus().phase).toBe("storage");
  expect(workers[0].terminate).toHaveBeenCalledOnce();
  await removePack();
  expect(drop.mock.calls).toEqual([[PACK_CACHE], [WORKER_CACHE]]);
  expect(packStatus().phase).toBe("available");
});

it("cannot resurrect an unmounted session when a cache check resolves late", async () => {
  const deferred = Promise.withResolvers<boolean>();
  has.mockReturnValue(deferred.promise);
  close = connectPack("classic");
  close();
  deferred.resolve(true);
  await flush();
  expect(workers).toHaveLength(0);
});

it("shows unavailable on a dead worker or watchdog timeout without a stale renderer", async () => {
  close = connectPack("classic");
  await flush();
  downloadPack();
  workers[0].onerror?.();
  expect(packStatus().phase).toBe("unavailable");
  downloadPack();
  workers[1].reply({ type: "ready" });
  prepareNeuralLine(line);
  await vi.advanceTimersByTimeAsync(12000);
  expect(workers[1].terminate).toHaveBeenCalledOnce();
  expect(neuralAvailable()).toBe(false);
});

it("does not attempt a download on unsupported hosts or when storage is blocked", async () => {
  has.mockRejectedValue(new Error("denied"));
  close = connectPack("classic");
  await flush();
  expect(packStatus().phase).toBe("storage");
  close();
  vi.stubGlobal("Worker", undefined);
  close = connectPack("classic");
  expect(packStatus().phase).toBe("unsupported");
  downloadPack();
  expect(workers).toHaveLength(0);
});
