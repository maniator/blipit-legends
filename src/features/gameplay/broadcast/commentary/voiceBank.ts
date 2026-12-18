import { BOOTH_BYTES, BOOTH_CLIPS } from "./voiceIndex";

type Status = "off" | "loading" | "ready" | "gesture" | "unavailable";
export type Clip = keyof typeof BOOTH_CLIPS;
export const boothKiB = Math.ceil(BOOTH_BYTES / 1024);

/** Capability probe only. Don't unlock audio or start a download until the
 * game, playback speed and volume allow it. A saved decision always wins. */
export function defaultStudio() {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return (
    !connection?.saveData &&
    typeof window.AudioContext?.prototype?.decodeAudioData === "function" &&
    typeof window.AudioContext.prototype.createBufferSource === "function" &&
    Boolean(document.createElement("audio").canPlayType("audio/mpeg"))
  );
}

export function availableClip(key: string): Clip | undefined {
  return Object.hasOwn(BOOTH_CLIPS, key) ? (key as Clip) : undefined;
}

interface Bank {
  context: AudioContext;
  output: GainNode;
  samples?: AudioBuffer;
}

let bank: Bank | undefined;
let status: Status = "off";
const listeners = new Set<() => void>();
export const getBoothStatus = () => status;
export function subscribeBooth(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function update(next: Status) {
  if (status === next) return;
  status = next;
  for (const listener of listeners) listener();
}

export function volumeBooth(volume: number) {
  if (bank) bank.output.gain.value = volume * 0.82;
}

/** The signed-off takes are one same-origin MP3 with a generated offset table.
 * Never wait for a download, decode or autoplay unlock before calling a pitch. */
export function openBooth() {
  const request = new AbortController();
  let context: AudioContext | undefined;
  function dispose() {
    request.abort();
    document.removeEventListener("pointerdown", unlock);
    document.removeEventListener("keydown", unlock);
    if (context) {
      context.onstatechange = null;
      void context.close?.().catch(() => {});
    }
    context = undefined;
    bank = undefined;
    update("off");
  }

  function unlock() {
    if (context?.state === "suspended") void context.resume().catch(() => {});
  }

  function failed() {
    if (request.signal.aborted) return;
    dispose();
    update("unavailable");
  }

  try {
    context = new AudioContext({ sampleRate: 24000 });
    const output = context.createGain();
    output.connect(context.destination);
    const session: Bank = { context, output };
    bank = session;
    const refresh = () => {
      if (session.samples && bank === session)
        update(session.context.state === "running" ? "ready" : "gesture");
    };
    context.onstatechange = refresh;
    document.addEventListener("pointerdown", unlock, { passive: true });
    document.addEventListener("keydown", unlock);
    unlock();
    update("loading");
    void fetch(import.meta.env.BASE_URL + "broadcast/voices/v1/booth.mp3", {
      signal: request.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("No voice pack");
        const bytes = await response.arrayBuffer();
        if (request.signal.aborted) return;
        if (bytes.byteLength !== BOOTH_BYTES) throw new Error("Incomplete voice pack");
        session.samples = await session.context.decodeAudioData(bytes);
        refresh();
      })
      .catch(failed);
  } catch {
    failed();
  }
  return dispose;
}

export function playClip(clip: Clip, volume: number, done: () => void) {
  if (!bank?.samples || bank.context.state !== "running") return;
  const [offset, length] = BOOTH_CLIPS[clip];
  if (bank.samples.duration < offset + length) return;
  let source: AudioBufferSourceNode | undefined;
  try {
    volumeBooth(volume);
    const node = bank.context.createBufferSource();
    source = node;
    node.buffer = bank.samples;
    node.connect(bank.output);
    node.onended = () => {
      node.disconnect();
      done();
    };
    node.start(0, offset, length);
    return () => {
      node.onended = null;
      node.stop();
      node.disconnect();
    };
  } catch {
    source?.disconnect();
    return;
  }
}
