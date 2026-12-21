import { SAMPLE_RATE } from "./kokoro";
import type { VoicePack } from "./pack";
import type { FromWorker, SpeechJob, ToWorker } from "./protocol";

/**
 * Turns lines into audio on one or two workers. Holds the queue here, so a line nobody wants
 * any more costs nothing, and keeps recent clips, because "Strike one" comes around often.
 */
export interface SynthPool {
  /** Resolves with the audio, or null if it was abandoned or could not be made. */
  request(job: SpeechJob, signal: AbortSignal): Promise<Float32Array | null>;
  isReady(): boolean;
  dispose(): void;
}

export interface SynthPoolOptions {
  pack: VoicePack;
  onFailure: (reason: string) => void;
  /** How long a clip took to make, and how long it plays. */
  onClip?: (madeInS: number, lastsS: number) => void;
  createWorker?: () => Worker;
  plan?: WorkerPlan;
}

export interface WorkerPlan {
  workers: number;
  threads: number;
}

const MAX_CLIPS = 200;

const defaultWorker = () =>
  new Worker(new URL("./kokoro.worker.ts", import.meta.url), { type: "module" });

/**
 * One model with several threads where the page is cross-origin isolated. Elsewhere threads are
 * not allowed, so roomy devices run two copies side by side; each costs about 450 MB.
 */
export const planWorkers = (): WorkerPlan => {
  const cores = navigator.hardwareConcurrency ?? 2;
  if (globalThis.crossOriginIsolated) {
    return { workers: 1, threads: Math.max(1, Math.min(4, Math.floor(cores / 2))) };
  }
  // Phones end pages that use too much memory, and Safari does not say how much there is.
  const memory = (navigator as { deviceMemory?: number }).deviceMemory ?? 0;
  const phone = /android|iphone|ipad|mobile/i.test(navigator.userAgent);
  return { workers: cores >= 4 && memory >= 8 && !phone ? 2 : 1, threads: 1 };
};

interface Clip {
  key: string;
  job: SpeechJob;
  audio: Promise<Float32Array | null>;
  settle: (samples: Float32Array | null) => void;
  state: "queued" | "running" | "done";
  waiters: number;
}

const keyOf = ({ speaker, energy, text }: SpeechJob) => `${speaker}|${energy}|${text}`;

export const createSynthPool = (options: SynthPoolOptions): SynthPool => {
  const { pack, onFailure, onClip, createWorker = defaultWorker, plan = planWorkers() } = options;
  const clips = new Map<string, Clip>();
  const queue: Clip[] = [];
  const idle: Worker[] = [];
  const workers = new Set<Worker>();
  const running = new Map<Worker, Clip>();
  const startedAt = new Map<Worker, number>();
  let disposed = false;
  let anyReady = false;

  const shutDown = () => {
    disposed = true;
    workers.forEach((worker) => worker.terminate());
    clips.forEach((clip) => clip.settle(null));
    clips.clear();
    queue.length = 0;
  };

  const dispatch = () => {
    while (idle.length > 0 && queue.length > 0) {
      const worker = idle.pop()!;
      const clip = queue.shift()!;
      clip.state = "running";
      running.set(worker, clip);
      startedAt.set(worker, performance.now());
      worker.postMessage({ type: "speak", job: clip.job } satisfies ToWorker);
    }
  };

  const lose = (worker: Worker, reason: string) => {
    if (disposed) return;
    worker.terminate();
    workers.delete(worker);
    running.get(worker)?.settle(null);
    running.delete(worker);
    const at = idle.indexOf(worker);
    if (at >= 0) idle.splice(at, 1);
    if (workers.size > 0) return;
    shutDown();
    onFailure(reason);
  };

  const launch = (files: Record<string, Blob>, remaining: number) => {
    const worker = createWorker();
    workers.add(worker);
    worker.onerror = () => lose(worker, "The voice model stopped unexpectedly.");
    worker.onmessage = ({ data }: MessageEvent<FromWorker>) => {
      if (disposed) return;
      if (data.type === "failed") {
        lose(worker, "The voice model could not start on this device.");
        return;
      }
      if (data.type === "ready") {
        anyReady = true;
        // The second copy loads only once the first has proved that it can.
        if (remaining > 1) launch(files, remaining - 1);
      } else {
        const madeInS = (performance.now() - (startedAt.get(worker) ?? 0)) / 1000;
        running.get(worker)?.settle(data.samples);
        running.delete(worker);
        if (data.samples) onClip?.(madeInS, data.samples.length / SAMPLE_RATE);
        if (disposed) return;
      }
      idle.push(worker);
      dispatch();
    };
    worker.postMessage({ type: "init", files, threads: plan.threads } satisfies ToWorker);
  };

  Promise.all(pack.files().map(async (name) => [name, await pack.read(name)] as const)).then(
    (entries) => {
      if (!disposed) launch(Object.fromEntries(entries), plan.workers);
    },
    () => {
      if (disposed) return;
      shutDown();
      onFailure("The voice download is incomplete.");
    },
  );

  const clipFor = (job: SpeechJob): Clip => {
    const key = keyOf(job);
    const known = clips.get(key);
    if (known) {
      // Re-insert, so the map stays ordered by last use.
      clips.delete(key);
      clips.set(key, known);
      return known;
    }
    let resolve: (samples: Float32Array | null) => void = () => undefined;
    const clip: Clip = {
      key,
      job,
      audio: new Promise((r) => (resolve = r)),
      state: "queued",
      waiters: 0,
      settle(samples) {
        clip.state = "done";
        if (!samples) clips.delete(key);
        resolve(samples);
      },
    };
    clips.set(key, clip);
    queue.push(clip);
    for (const [oldKey, old] of clips) {
      if (clips.size <= MAX_CLIPS) break;
      if (old.state === "done") clips.delete(oldKey);
    }
    return clip;
  };

  return {
    request(job, signal) {
      if (disposed || signal.aborted) return Promise.resolve(null);
      const clip = clipFor(job);
      clip.waiters++;
      dispatch();
      return new Promise((resolve) => {
        const abandon = () => {
          clip.waiters--;
          // A line already being made is worth finishing; it may be wanted again.
          if (clip.waiters === 0 && clip.state === "queued") {
            queue.splice(queue.indexOf(clip), 1);
            clip.settle(null);
          }
          resolve(null);
        };
        signal.addEventListener("abort", abandon, { once: true });
        void clip.audio.then((samples) => {
          if (signal.aborted) return;
          signal.removeEventListener("abort", abandon);
          clip.waiters--;
          resolve(samples);
        });
      });
    },
    isReady: () => anyReady,
    dispose: shutDown,
  };
};
