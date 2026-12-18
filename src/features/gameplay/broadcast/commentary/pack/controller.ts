import { installNeuralRenderer, type NeuralAudio, type NeuralRenderer } from "../neural";
import { type Pairing, setActivePairing } from "../personalities";
import { type Message, PACK_CACHE, type Reply, SAMPLE_RATE, WORKER_CACHE } from "./protocol";

type Phase =
  | "off"
  | "unsupported"
  | "available"
  | "checking"
  | "downloading"
  | "ready"
  | "stopped"
  | "unavailable"
  | "storage"
  | "clearing";
interface State {
  phase: Phase;
  percent: number;
}
let state: State = { phase: "off", percent: 0 };
const listeners = new Set<() => void>();
export const packStatus = () => state;
export function subscribePack(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
function update(phase: Phase, percent = 0) {
  state = { phase, percent };
  for (const listener of listeners) listener();
}

let owner: { pair: Pairing } | undefined;
let disconnect: (() => void) | undefined;
export function stopPack() {
  disconnect?.();
  disconnect = undefined;
  update(owner ? "stopped" : "off");
}

interface Job {
  id: number;
  signal: AbortSignal;
  message: Message;
  finish: (audio?: NeuralAudio) => void;
}

/** Only one tab-local worker, shared across cameras and modes. Keep the
 * pending queue here so skips can remove work before a busy WASM call returns. */
function start(download: boolean) {
  if (!owner || disconnect || state.phase === "unsupported" || state.phase === "clearing") return;
  const { pair } = owner;
  update(download ? "downloading" : "checking");
  let worker: Worker;
  try {
    worker = new Worker(new URL("./voiceWorker.ts", import.meta.url), { type: "module" });
  } catch {
    update("unavailable");
    return;
  }
  let uninstall: (() => void) | undefined;
  let active: Job | undefined;
  let queue: Job[] = [];
  let sequence = 0;
  let timer: ReturnType<typeof setTimeout>;
  const dispose = () => {
    clearTimeout(timer);
    worker.terminate();
    uninstall?.();
    queue = [];
  };
  disconnect = dispose;
  function fail(reason: Phase = "unavailable") {
    if (disconnect !== dispose) return;
    stopPack();
    update(reason);
  }
  function arm(ms: number) {
    clearTimeout(timer);
    timer = setTimeout(() => fail(), ms);
  }
  function next() {
    if (active || disconnect !== dispose) return;
    active = queue.shift();
    if (!active) return;
    arm(8500);
    worker.postMessage(active.message);
  }
  const render: NeuralRenderer = ({ signal, ...line }) =>
    new Promise((resolve, reject) => {
      const id = ++sequence;
      const abort = () => {
        queue = queue.filter((item) => item.id !== id);
        reject(new Error("Discarded call"));
      };
      if (signal.aborted) return abort();
      signal.addEventListener("abort", abort, { once: true });
      queue.push({
        id,
        signal,
        message: { type: "render", id, line: { ...line, pair } },
        finish(audio) {
          signal.removeEventListener("abort", abort);
          if (audio) resolve(audio);
          else reject(new Error("No reading"));
        },
      });
      next();
    });
  worker.onerror = worker.onmessageerror = () => fail();
  worker.onmessage = ({ data }: MessageEvent<Reply>) => {
    if (disconnect !== dispose) return;
    switch (data.type) {
      case "progress":
        arm(60000);
        return update(download ? "downloading" : "checking", data.percent);
      case "failed":
        return fail(data.reason);
      case "ready":
        clearTimeout(timer);
        uninstall = installNeuralRenderer(render);
        return update("ready", 100);
      case "result":
        if (active?.id !== data.id) return;
        clearTimeout(timer);
        if (!active.signal.aborted)
          active.finish(
            data.samples ? { samples: data.samples, sampleRate: SAMPLE_RATE } : undefined,
          );
        active = undefined;
        next();
    }
  };
  arm(60000);
  worker.postMessage({ type: "open", download } satisfies Message);
}

/** The only path that permits a model fetch. Never invoke on mount. */
export const downloadPack = () => start(true);

export async function removePack() {
  stopPack();
  const session = owner;
  update("clearing");
  try {
    await Promise.all([caches.delete(PACK_CACHE), caches.delete(WORKER_CACHE)]);
    if (owner === session) update(owner ? "available" : "off");
  } catch {
    if (owner === session) update("storage");
  }
}

export function connectPack(pair: Pairing) {
  const session = { pair };
  stopPack();
  owner = session;
  // Recorded calls now exist for both local pairs. A stopped, downloading
  // or missing worker changes synthesis availability, never the hosts.
  setActivePairing(pair);
  if (
    typeof Worker === "undefined" ||
    typeof WebAssembly === "undefined" ||
    !globalThis.crypto?.subtle ||
    !("caches" in globalThis)
  ) {
    update("unsupported");
  } else {
    update("checking");
    void (async () => {
      try {
        const stored = await caches.has(PACK_CACHE);
        if (owner !== session || state.phase !== "checking") return;
        if (stored) start(false);
        else update("available");
      } catch {
        if (owner === session) update("storage");
      }
    })();
  }
  return () => {
    if (owner !== session) return;
    owner = undefined;
    setActivePairing("classic");
    stopPack();
  };
}
