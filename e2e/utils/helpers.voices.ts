import type { BrowserContext, Page } from "@playwright/test";
import { createHash } from "crypto";

/**
 * Stand-ins for what the announcers speak with. The browsers here have no installed voices, and
 * the studio voices are about 90 MB, so tests bring their own of both. Everything between them
 * is the real thing: the booth, the download, Cache Storage, the voice worker and the mixer.
 */

export interface Spoken {
  text: string;
  /** The browser's own speech, a clip from the studio voices, or one recorded ahead of time. */
  by: "device" | "studio" | "recorded";
  at: number;
}

interface VoiceLog {
  spoken: Spoken[];
  /** Times at which speech that was still going was cut off. */
  cuts: number[];
  /** Lines the booth asked the browser to say while nobody was on the page. */
  askedWhileAway: number;
  /** The line being said, "studio clip" while one of those plays, or null. */
  speaking: () => string | null;
}
type VoiceWindow = Window & { __voices: VoiceLog };

/**
 * Replaces the browser's speech with one that remembers what it was asked to say. It copies three
 * habits of Chrome on Android that have silenced the announcers before: `resume` does nothing
 * when no line is waiting, a paused queue keeps later lines waiting, and leaving the page drops
 * the line being said without telling anyone. By default lines take a quarter of their real time.
 */
export const installVoices = async (
  page: Page,
  msPerWord = 90,
  { recordings = false } = {},
): Promise<void> => {
  // Without recorded lines, the browser's or the studio voices do the talking.
  if (!recordings)
    await page
      .context()
      .route("**/broadcast/booth/manifest.json", (route) =>
        route.fulfill({ json: { styles: [], clips: { play_by_play: { x: "x" }, color: {} } } }),
      );
  await page.addInitScript((pace) => {
    const clips = new Set<AudioBufferSourceNode>();
    const clipAudible = () => [...clips].some(({ context }) => context.state === "running");
    const log: VoiceLog = {
      spoken: [],
      cuts: [],
      askedWhileAway: 0,
      speaking: () => current?.line.text ?? (clipAudible() ? "studio clip" : null),
    };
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
        if (document.hidden) log.askedWhileAway++;
        queue.push({ line });
        next();
      },
      cancel: () => {
        const canceled = [...(current ? [current] : []), ...queue];
        queue = [];
        drop();
        // Browsers report this a moment later, when the booth may already be on its next line.
        canceled.forEach(({ line }) =>
          window.setTimeout(() => line.onerror?.(new Event("error") as SpeechSynthesisErrorEvent)),
        );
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

    const recordings = new WeakSet<ArrayBuffer>();
    const recorded = new WeakSet<AudioBuffer>();
    const { arrayBuffer } = Response.prototype;
    Response.prototype.arrayBuffer = async function () {
      const file = await arrayBuffer.call(this);
      if (/\/broadcast\/booth\/.*\.mp3$/.test(this.url)) recordings.add(file);
      return file;
    };
    const { slice } = ArrayBuffer.prototype;
    ArrayBuffer.prototype.slice = function (...range) {
      const copy = slice.apply(this, range);
      if (recordings.has(this)) recordings.add(copy);
      return copy;
    };
    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = async function (file, ...rest) {
      const known = recordings.has(file);
      const sound = await decode.call(this, file, ...rest);
      if (known) recorded.add(sound);
      return sound;
    };

    // Studio clips are the only sound made at the voice model's own rate.
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      if (this.buffer?.sampleRate === 24_000 && this.context.state === "running") {
        clips.add(this);
        this.addEventListener("ended", () => clips.delete(this));
        // One that starts partway in is the same clip going on after a pause.
        if (!args[1]) log.spoken.push({ text: "", by: "studio", at: performance.now() });
      }
      if (this.buffer && recorded.has(this.buffer) && this.context.state === "running" && !args[1])
        log.spoken.push({ text: "", by: "recorded", at: performance.now() });
      return start.apply(this, args);
    };
  }, msPerWord);
};

export const spokenLines = (page: Page): Promise<Spoken[]> =>
  page.evaluate(() => (window as unknown as VoiceWindow).__voices.spoken);

/** What is being said at this moment ("studio clip" for the studio voices), or null. */
export const lineOnAir = (page: Page): Promise<string | null> =>
  page.evaluate(() => (window as unknown as VoiceWindow).__voices.speaking());

/** How many times speech that was still going has been cut off. */
export const timesCut = (page: Page): Promise<number> =>
  page.evaluate(() => (window as unknown as VoiceWindow).__voices.cuts.length);

/** How many lines the browser was asked to say while the page was hidden. */
export const linesAskedWhileAway = (page: Page): Promise<number> =>
  page.evaluate(() => (window as unknown as VoiceWindow).__voices.askedWhileAway);

export interface StudioOptions {
  /** How long a line takes to make, as a share of how long it plays. Over 0.7 is too slow. */
  effort?: number;
  /** "never" starts and then says nothing more; "crashes" cannot start at all. */
  starts?: "normally" | "never" | "crashes";
  /** The voice model stops for good after making this many clips. */
  clipsBeforeCrash?: number;
  /** How long a clip plays. Real speech is about 0.06; the default hurries. */
  secondsPerCharacter?: number;
}

const SPEECH_RATE = 24_000;

/** The two libraries the voice worker loads from the download, cut down to what it calls. */
const runtime = ({
  effort = 0.05,
  starts = "normally",
  clipsBeforeCrash = 1e6,
  secondsPerCharacter = 0.015,
}: StudioOptions): string => `
let clips = 0;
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
        if (++clips > ${clipsBeforeCrash}) {
          setTimeout(() => { throw new Error("out of memory"); });
          await new Promise(() => {});
        }
        const seconds = Math.max(0.4, input_ids.data.length * ${secondsPerCharacter});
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
  hold: (name: StudioFile) => void;
  release: () => void;
  /** Answers this file with something wrong until `repair` is called. */
  breakFile: (name: StudioFile, how: "missing" | "damaged") => void;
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
type StudioFile = (typeof STUDIO_FILES)[number];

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
    const name = new URL(route.request().url()).pathname.split("/").pop()!;
    if (name !== "manifest.json") requested.push(name);
    if (!connected) return route.abort("internetdisconnected");
    if (name === "manifest.json") return route.fulfill({ json: manifest });
    if (STUDIO_FILES.indexOf(name as StudioFile) >= heldFrom) await gate;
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
      heldFrom = STUDIO_FILES.indexOf(name);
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
    /** Frames asked for while away, by the number they got on coming back. */
    const moved = new Map<number, number>();
    let id = 1e9;
    window.requestAnimationFrame = (callback) => {
      if (!hidden) return request(callback);
      waiting.set(++id, callback);
      return id;
    };
    const cancel = window.cancelAnimationFrame.bind(window);
    window.cancelAnimationFrame = (handle) => {
      if (!waiting.delete(handle)) cancel(moved.get(handle) ?? handle);
    };
    Object.assign(window, {
      __setHidden(next: boolean) {
        hidden = next;
        document.dispatchEvent(new Event("visibilitychange"));
        if (next) return;
        moved.clear();
        waiting.forEach((callback, asked) => moved.set(asked, request(callback)));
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

/** Puts the picture in a floating window, as far as the page can tell. */
export const floatPicture = (page: Page): Promise<void> =>
  page.evaluate(() => {
    const video = document.createElement("video");
    Object.defineProperty(document, "pictureInPictureElement", { get: () => video });
    document.dispatchEvent(new Event("enterpictureinpicture"));
  });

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
