import { localBanks } from "./localBanks";
import { type FlightCall, type LocalFlight, localFlightText } from "./performance";
import { currentPairing, type Pairing } from "./personalities";
import { BOOTH_BYTES, BOOTH_CLIPS } from "./voiceIndex";

type Status = "off" | "loading" | "ready" | "gesture" | "unavailable" | "local";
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

export function availableClip(key: string, seconds = Infinity): Clip | undefined {
  if (!Object.hasOwn(BOOTH_CLIPS, key)) return;
  const clip = key as Clip;
  return (bank?.clips ?? BOOTH_CLIPS)[clip][1] <= seconds ? clip : undefined;
}

type Cue = readonly [number, number];
interface Bank {
  context: AudioContext;
  output: GainNode;
  pair: Pairing;
  clips: Record<Clip, Cue> & Partial<Record<LocalFlight, Cue>>;
  samples?: AudioBuffer;
}

let bank: Bank | undefined;
let status: Status = "off";
const listeners = new Set<() => void>();
export const getBoothStatus = () => status;

/** A missing pair or suspended mixer must still allow the prepared live read. */
export function availableLocalFlight(key: FlightCall) {
  if (status !== "ready" || !bank?.samples || bank.pair !== currentPairing()) return;
  if (!Object.hasOwn(localFlightText, key)) return;
  const clip = key as LocalFlight;
  if (bank.clips[clip]) return clip;
}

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
export function openBooth({
  neural = false,
  pair = "classic",
}: { neural?: boolean; pair?: Pairing } = {}) {
  // A tight deadline must not move the microphone to a different actor.
  // Fetch one matching cue sheet, even if the inference worker is offline.
  const { clips, bytes: expected } = neural
    ? localBanks[pair]
    : { clips: BOOTH_CLIPS, bytes: BOOTH_BYTES };
  const file = neural ? pair : "booth";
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
    // Offline installations can outlive a separately cached studio MP3.
    // Keep their PCM mixer and user-gesture unlock alive until teardown.
    if (neural && context && bank?.context === context) {
      const mixer = context;
      const refresh = () => update(mixer.state === "running" ? "local" : "gesture");
      mixer.onstatechange = refresh;
      refresh();
      return;
    }
    dispose();
    update("unavailable");
  }

  try {
    context = new AudioContext({ sampleRate: 24000 });
    const output = context.createGain();
    output.connect(context.destination);
    const session: Bank = { context, output, clips, pair: neural ? pair : "classic" };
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
    void fetch(import.meta.env.BASE_URL + "broadcast/voices/v1/" + file + ".mp3", {
      signal: request.signal,
    })
      .then(async (response) => {
        if (!response.ok) throw new Error("No voice pack");
        const bytes = await response.arrayBuffer();
        if (request.signal.aborted) return;
        if (bytes.byteLength !== expected) throw new Error("Incomplete voice pack");
        const decoded = await session.context.decodeAudioData(bytes);
        if (request.signal.aborted) return;
        if (
          !Number.isFinite(decoded.duration) ||
          Object.values(session.clips).some(([start, length]) => start + length > decoded.duration)
        )
          throw new Error("Truncated voice pack");
        session.samples = decoded;
        refresh();
      })
      .catch(failed);
  } catch {
    failed();
  }
  return dispose;
}

export function playClip(clip: Clip | LocalFlight, volume: number, done: () => void, pa = false) {
  if (!bank?.samples || bank.context.state !== "running" || bank.pair !== currentPairing()) return;
  const cue = bank.clips[clip];
  if (!cue) return;
  const [offset, length] = cue;
  if (bank.samples.duration < offset + length) return;
  return playBuffer(bank.samples, { offset, length, volume, done, pa });
}

interface Delivery {
  pa?: boolean;
  volume: number;
  done: () => void;
}

/** Prepared local speech uses the exact same mixer, timing and cancellation
 * path as studio takes. Bring the loudest sample below the pack's peak. */
export function playSamples(
  { samples, sampleRate }: { samples: Float32Array; sampleRate: number },
  delivery: Delivery,
) {
  if (bank?.context.state !== "running") return;
  try {
    const buffer = bank.context.createBuffer(1, samples.length, sampleRate);
    const mono = buffer.getChannelData(0);
    let peak = 0;
    let energy = 0;
    for (const value of samples) {
      peak = Math.max(peak, Math.abs(value));
      energy += value * value;
    }
    if (!peak) return;
    const gain = Math.min(0.7 / peak, 0.115 / Math.sqrt(energy / samples.length));
    const fade = Math.round(sampleRate * 0.005);
    for (let i = 0; i < mono.length; i++)
      mono[i] = samples[i] * gain * Math.min(1, i / fade, (mono.length - 1 - i) / fade);
    return playBuffer(buffer, { ...delivery, offset: 0, length: buffer.duration });
  } catch {
    // Unsupported PCM formats fall through to the regular booth.
    return;
  }
}

function playBuffer(
  buffer: AudioBuffer,
  { offset, length, volume, done, pa }: Delivery & { offset: number; length: number },
) {
  if (!bank) return;
  let source: AudioBufferSourceNode | undefined;
  let speaker: BiquadFilterNode | undefined;
  try {
    volumeBooth(volume);
    const node = bank.context.createBufferSource();
    source = node;
    node.buffer = buffer;
    // The walk-up uses the park loudspeakers. Keep a broad midrange pass
    // for intelligible names while the booth retains its full bandwidth.
    if (pa && bank.context.createBiquadFilter) {
      speaker = bank.context.createBiquadFilter();
      speaker.type = "bandpass";
      speaker.frequency.value = 1420;
      speaker.Q.value = 0.42;
      speaker.connect(bank.output);
    }
    node.connect(speaker ?? bank.output);
    node.onended = () => {
      node.disconnect();
      speaker?.disconnect();
      done();
    };
    node.start(0, offset, length);
    return () => {
      node.onended = null;
      node.stop();
      node.disconnect();
      speaker?.disconnect();
    };
  } catch {
    source?.disconnect();
    speaker?.disconnect();
    return;
  }
}
