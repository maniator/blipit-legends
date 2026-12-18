/// <reference lib="webworker" />
import { readPack } from "./assets";
import { packFiles } from "./manifest";
import { type Message, PACK_CACHE, type Reply } from "./protocol";
import { prepareSpeech } from "./runtime";

declare const self: DedicatedWorkerGlobalScope;
let render: Awaited<ReturnType<typeof prepareSpeech>> | undefined;
const send = (reply: Reply) =>
  self.postMessage(reply, reply.type === "result" && reply.samples ? [reply.samples.buffer] : []);

self.onmessage = async ({ data }: MessageEvent<Message>) => {
  if (data.type === "open") {
    try {
      const files = await readPack(packFiles, {
        cache: await caches.open(PACK_CACHE),
        download: data.download,
        progress: (percent) => send({ type: "progress", percent }),
      });
      render = await prepareSpeech(files);
      send({ type: "ready" });
    } catch (error) {
      const storage =
        error instanceof DOMException &&
        ["QuotaExceededError", "SecurityError"].includes(error.name);
      send({ type: "failed", reason: storage ? "storage" : "unavailable" });
    }
    return;
  }
  try {
    const samples = await render?.(data.line);
    send({ type: "result", id: data.id, samples });
  } catch {
    // A single unpronounceable line cannot take the entire booth offline.
    send({ type: "result", id: data.id });
  }
};
