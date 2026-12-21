import type { BrowserContext, Page } from "@playwright/test";
import { createHash } from "crypto";

/**
 * Stand-ins for what the announcers speak with. The browsers here have no installed voices, and
 * the studio voices are about 90 MB, so tests bring their own of both. Everything between them
 * is the real thing: the booth, the download, Cache Storage, the voice worker and the mixer.
 */

export interface Spoken {
  text: string;
  /** "device" is the browser's own speech; "studio" is a clip played into the mixer. */
  by: "device" | "studio";
  at: number;
}

interface VoiceLog {
  spoken: Spoken[];
  /** Times at which speech that was still going was cut off. */
  cuts: number[];
  /** The line being said, or null. */
  speaking: () => string | null;
}
type VoiceWindow = Window & { __voices: VoiceLog };

/**
 * Replaces the browser's speech with one that remembers what it was asked to say. It copies three
 * habits of Chrome on Android that have silenced the announcers before: `resume` does nothing
 * when no line is waiting, a paused queue keeps later lines waiting, and leaving the page drops
 * the line being said without telling anyone. By default lines take a quarter of their real time.
 */
export const installVoices = async (page: Page, msPerWord = 90): Promise<void> => {
  await page.addInitScript((pace) => {
    const log: VoiceLog = { spoken: [], cuts: [], speaking: () => current?.line.text ?? null };
    (window as unknown as VoiceWindow).__voices = log;

    type Entry = { line: SpeechSynthesisUtterance; timer?: number };
    let queue: Entry[] = [];
    let current: Entry | null = null;
    let paused = false;
    const next = () => {
      if (current || paused || document.hidden) return;
      const entry = queue.shift();
      if (!entry) return;
      current = entry;
      log.spoken.push({ text: entry.line.text, by: "device", at: performance.now() });
      entry.line.onstart?.(new Event("start") as SpeechSynthesisEvent);
      const words = entry.line.text.split(/\s+/).length;
      entry.timer = window.setTimeout(
        () => {
          if (current !== entry) return;
          current = null;
          entry.line.onend?.(new Event("end") as SpeechSynthesisEvent);
          next();
        },
        (words * pace) / entry.line.rate,
      );
    };
    const drop = () => {
      if (current) {
        window.clearTimeout(current.timer);
        log.cuts.push(performance.now());
      }
      current = null;
    };
    class Utterance {
      voice = null;
      lang = "";
      rate = 1;
      pitch = 1;
      volume = 1;
      onstart = null;
      onend = null;
      onerror = null;
      constructor(readonly text: string) {}
    }
    const voices = ["Google David", "Google Zira"].map((name) => ({ name, lang: "en-US" }));
    const synth = {
      getVoices: () => voices,
      speak: (line: SpeechSynthesisUtterance) => {
        queue.push({ line });
        next();
      },
      cancel: () => {
        queue = [];
        drop();
      },
      pause: () => {
        paused = true;
      },
      resume: () => {
        if (!queue.length && !current) return;
        paused = false;
        next();
      },
    };
    Object.defineProperty(window, "speechSynthesis", { value: synth, configurable: true });
    Object.defineProperty(window, "SpeechSynthesisUtterance", { value: Utterance });
    document.addEventListener("visibilitychange", () => document.hidden && drop(), true);

    // Studio clips are the only sound made at the voice model's own rate.
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer?.sampleRate === 24_000)
        log.spoken.push({ text: "", by: "studio", at: performance.now() });
      return start.apply(this, args);
    };
  }, msPerWord);
};

export const spokenLines = (page: Page): Promise<Spoken[]> =>
  page.evaluate(() => (window as unknown as VoiceWindow).__voices.spoken);

/** What the browser's own speech is saying at this moment, or null. */
export const lineOnAir = (page: Page): Promise<string | null> =>
  page.evaluate(() => (window as unknown as VoiceWindow).__voices.speaking());

export interface StudioOptions {
  /** How long a line takes to make, as a share of how long it plays. Over 0.6 is too slow. */
  effort?: number;
  /** "never" starts and then says nothing more; "crashes" cannot start at all. */
  starts?: "normally" | "never" | "crashes";
}

const SPEECH_RATE = 24_000;

/** The two libraries the voice worker loads from the download, cut down to what it calls. */
const runtime = ({ effort = 0.05, starts = "normally" }: StudioOptions): string => `
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const env = { wasm: {} };
export class Tensor {
  constructor(type, data) { this.data = data; }
}
export const InferenceSession = {
  async create() {
    if (${starts === "crashes"}) throw new Error("no memory");
    if (${starts === "never"}) await new Promise(() => {});
    return {
      async run({ input_ids }) {
        const seconds = Math.max(0.4, input_ids.data.length * 0.015);
        await wait(seconds * ${effort} * 1000);
        const data = new Float32Array(Math.round(seconds * ${SPEECH_RATE}));
        for (let i = 0; i < data.length; i++) data[i] = 0.2 * Math.sin(i / 20);
        return { waveform: { data } };
      },
    };
  },
};`;

export interface StudioDownload {
  /** Names of the voice files asked for so far, in order. The manifest is not one of them. */
  requested: string[];
  /** Makes files from this one on wait until `release` is called, as on a slow connection. */
  hold: (name: string) => void;
  release: () => void;
  /** Answers this file with something wrong until `repair` is called. */
  breakFile: (name: string, how: "missing" | "damaged") => void;
  repair: () => void;
  /** The connection is gone. Playwright would otherwise still answer for the site. */
  disconnect: () => void;
}

export const STUDIO_FILES = [
  "ort.mjs",
  "ort-wasm.mjs",
  "ort-wasm.wasm",
  "phonemizer.js",
  "am_fenrir.bin",
  "am_michael.bin",
  "af_heart.bin",
  "model.part0",
  "model.part1",
] as const;

/** Puts a small studio voice download on the site. */
export const serveStudioVoices = async (
  context: BrowserContext,
  options: StudioOptions = {},
): Promise<StudioDownload> => {
  const contents: Record<string, Buffer> = {
    "ort.mjs": Buffer.from(runtime(options)),
    "phonemizer.js": Buffer.from("export const phonemize = async (text) => [text.toLowerCase()];"),
  };
  // Filler differs per file, so no two share a checksum.
  STUDIO_FILES.forEach((name, i) => (contents[name] ??= Buffer.alloc(400_000, i + 1)));
  const manifest = {
    version: "test-1",
    files: STUDIO_FILES.map((name) => ({
      name,
      bytes: contents[name].byteLength,
      sha256: createHash("sha256").update(contents[name]).digest("hex"),
    })),
  };

  const requested: string[] = [];
  let heldFrom = Infinity;
  let open = () => {};
  let gate = Promise.resolve();
  let connected = true;
  let broken: { name: string; how: "missing" | "damaged" } | null = null;

  await context.route("**/broadcast/voices/**", async (route) => {
    if (!connected) return route.abort("internetdisconnected");
    const name = new URL(route.request().url()).pathname.split("/").pop()!;
    if (name === "manifest.json") return route.fulfill({ json: manifest });
    requested.push(name);
    if (STUDIO_FILES.indexOf(name as (typeof STUDIO_FILES)[number]) >= heldFrom) await gate;
    const wrong = broken?.name === name ? broken.how : null;
    // A stopped download is no longer there to answer.
    await route
      .fulfill(
        wrong === "missing"
          ? { status: 404 }
          : { body: wrong ? Buffer.from("damaged") : contents[name] },
      )
      .catch(() => undefined);
  });

  return {
    requested,
    hold(name) {
      heldFrom = STUDIO_FILES.indexOf(name as (typeof STUDIO_FILES)[number]);
      gate = new Promise((resolve) => (open = resolve));
    },
    release() {
      heldFrom = Infinity;
      open();
    },
    breakFile: (name, how) => (broken = { name, how }),
    repair: () => (broken = null),
    disconnect: () => (connected = false),
  };
};

/**
 * Leaves the page for another app, or comes back. A hidden page gets no animation frames, so
 * those stop too.
 */
export const installAppSwitching = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    let hidden = false;
    Object.defineProperty(document, "hidden", { get: () => hidden });
    Object.defineProperty(document, "visibilityState", {
      get: () => (hidden ? "hidden" : "visible"),
    });
    const request = window.requestAnimationFrame.bind(window);
    const waiting = new Map<number, FrameRequestCallback>();
    let id = 1e9;
    window.requestAnimationFrame = (callback) => {
      if (!hidden) return request(callback);
      waiting.set(++id, callback);
      return id;
    };
    const cancel = window.cancelAnimationFrame.bind(window);
    window.cancelAnimationFrame = (handle) => {
      if (!waiting.delete(handle)) cancel(handle);
    };
    Object.assign(window, {
      __setHidden(next: boolean) {
        hidden = next;
        document.dispatchEvent(new Event("visibilitychange"));
        if (next) return;
        waiting.forEach((callback) => request(callback));
        waiting.clear();
      },
    });
  });
};

const setHidden = (page: Page, hidden: boolean): Promise<void> =>
  page.evaluate(
    (next) => (window as unknown as { __setHidden: (h: boolean) => void }).__setHidden(next),
    hidden,
  );
export const leaveForAnotherApp = (page: Page): Promise<void> => setHidden(page, true);
export const comeBack = (page: Page): Promise<void> => setHidden(page, false);

/**
 * For tests that listen rather than look: 3D runs as usual but nothing is drawn, and only about
 * twenty times a second. Drawing in software would take most of the time.
 */
export const skipDrawing = async (page: Page): Promise<void> => {
  await page.addInitScript(() => {
    for (const draw of ["drawElements", "drawArrays", "drawElementsInstanced"] as const)
      WebGL2RenderingContext.prototype[draw] = () => {};
    window.requestAnimationFrame = (callback) =>
      window.setTimeout(() => callback(performance.now()), 50);
    window.cancelAnimationFrame = (handle) => window.clearTimeout(handle);
  });
};
