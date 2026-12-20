import { isPerformance } from "./performance";
import type { Announcers, CommentaryPlan, Role } from "./types";
import { getBoothStatus, playSamples } from "./voiceBank";

interface Line {
  text: string;
  role: Role;
  energy: CommentaryPlan["energy"];
  /** The stadium PA uses a third speaker even though it shares the lead fader. */
  pa?: boolean;
}
export interface NeuralRequest extends Line {
  signal: AbortSignal;
}
export interface NeuralAudio {
  samples: Float32Array;
  sampleRate: number;
}
export type NeuralRenderer = (request: NeuralRequest) => Promise<NeuralAudio>;

interface Take {
  job: AbortController;
  timer: ReturnType<typeof setTimeout>;
  audio?: NeuralAudio;
  pending?: Promise<void>;
}

// At most six mono turns, including in-flight work, under 8 MiB at 48 kHz.
// Keep only this short-lived working set. Never persist generated names.
const cache = new Map<string, Take>();
let renderer: NeuralRenderer | undefined;
export const neuralAvailable = () => Boolean(renderer);
const keyFor = ({ role, text, energy, pa = false }: Line) =>
  JSON.stringify([role, energy, text, pa]);
const noop = () => {};

function discard(key: string, entry: Take) {
  if (cache.get(key) !== entry) return;
  cache.delete(key);
  clearTimeout(entry.timer);
  if (!entry.audio) entry.job.abort();
}

export function clearNeuralLines() {
  for (const [key, entry] of cache) discard(key, entry);
}

/** Install only a ready, opt-in renderer. Teardown invalidates late completions,
 * including when a replacement worker is installed in the same game. */
export function installNeuralRenderer(render: NeuralRenderer) {
  clearNeuralLines();
  renderer = render;
  return () => {
    if (renderer !== render) return;
    renderer = undefined;
    clearNeuralLines();
  };
}

function usable({ samples, sampleRate }: NeuralAudio) {
  if (
    !Number.isInteger(sampleRate) ||
    sampleRate < 8000 ||
    sampleRate > 48000 ||
    samples.length < sampleRate / 10 ||
    samples.length > sampleRate * 7
  )
    return false;
  let peak = 0;
  for (const value of samples) peak = Math.max(peak, Math.abs(value));
  // Float PCM can briefly exceed full scale. playSamples scales the entire
  // take to a maximum 0.7 peak before it reaches the speaker.
  return Number.isFinite(peak) && peak > 0.005;
}

/** Prepare only facts already committed by the simulation, never the next
 * pitch. Completion populates the cache and cannot trigger playback. */
export function prepareNeuralLine(line: Line) {
  const render = renderer;
  if (!render || !line.text || line.text.length > 200) return noop;
  const key = keyFor(line);
  if (cache.has(key)) return noop;
  if (cache.size >= 6) {
    const oldest = cache.entries().next().value;
    if (oldest) discard(...oldest);
  }
  const entry: Take = {
    job: new AbortController(),
    timer: setTimeout(() => discard(key, entry), 7200),
  };
  cache.set(key, entry);
  async function renderTake(generate: NeuralRenderer) {
    try {
      const audio = await generate({ ...line, signal: entry.job.signal });
      if (cache.get(key) !== entry) return;
      if (!usable(audio)) return discard(key, entry);
      clearTimeout(entry.timer);
      entry.audio = audio;
    } catch {
      discard(key, entry);
    }
  }
  entry.pending = renderTake(render);
  return () => {
    if (!entry.audio) discard(key, entry);
  };
}

/** Only auditions may request synthesis and wait for the entire result. */
export function prepareNamePreview(line: Line, ready: () => void) {
  const cancel = prepareNeuralLine(line);
  const pending = cache.get(keyFor(line))?.pending;
  if (!pending) return;
  void pending.then(ready);
  return cancel;
}

export function prepareNeuralExchange(plan: CommentaryPlan, channels: Announcers) {
  const prepare = (role: Role, text?: string) =>
    text && !channels[role].voice && channels[role].level
      ? prepareNeuralLine({ role, text, energy: plan.energy })
      : noop;
  const { call, analysis, detail, follow } = plan.recordings ?? {};
  const ready = getBoothStatus() === "ready";
  // The final-out take covers the lead. Rendering the score for both
  // speakers would put the analyst behind an unused job on the same worker.
  const recordedLead =
    detail &&
    (call === "finalOut" || call === "runSingle" || call === "runDouble" || call === "runTriple");
  const directed =
    ready &&
    (isPerformance(call) || call === "intentionalWalk" || recordedLead) &&
    !channels.lead.voice &&
    channels.lead.level;
  // A recorded interjection hands the name and score to the open mic.
  // Use the available time for that voice, even if the analyst is muted.
  if (directed && detail)
    return prepare(follow || !channels.analyst.level ? "lead" : "analyst", detail);
  const reply = plan.analysis ?? detail;
  // The single worker can start a personalized reply first if the booth
  // can cover the count. Still try the live count on longer pitches.
  const coveredCount =
    plan.energy === "calm" &&
    call &&
    reply &&
    !channels.analyst.voice &&
    channels.analyst.level &&
    ready;
  const priority = coveredCount && !analysis ? prepare("analyst", reply) : undefined;
  const lead =
    directed || (coveredCount && plan.delayMs <= 700) ? noop : prepare("lead", plan.call);
  const analyst = priority ?? (ready && isPerformance(analysis) ? noop : prepare("analyst", reply));
  return () => {
    lead();
    analyst();
  };
}

/** At the reveal, allow a short reaction beat for an important reading
 * already being rendered. Never begin a new job, or wait on an installation.
 * The mic owns cancellation and the original exchange watchdog still applies. */
export function waitForNeuralLine(line: Line, deliver: () => void, scoreBudgetMs = 0) {
  const take = cache.get(keyFor(line));
  if (!take?.pending || take.audio) return;
  let waiting = true;
  function cancel() {
    waiting = false;
    clearTimeout(timer);
  }
  function finish() {
    if (!waiting) return;
    cancel();
    deliver();
  }
  // A score after a homer or walk-off can arrive just behind the reaction.
  // Let the crowd breathe, reserving five seconds for the name and final
  // score. The mic still checks the actual duration before playing a word.
  const replyMs = Math.max(300, Math.min(720, scoreBudgetMs - 5000));
  const timer = setTimeout(finish, line.role === "lead" ? 720 : replyMs);
  void take.pending.then(finish);
  return cancel;
}

/** Measure only a finished reading. Never start or wait on a job to find out. */
export function preparedDurationMs(line: Line) {
  const audio = cache.get(keyFor(line))?.audio;
  return audio && Math.ceil((audio.samples.length * 1000) / audio.sampleRate);
}

/** A missed deadline falls through to the already available voices. */
export function tryNeuralLine(
  line: Line,
  delivery: { volume: number; done: () => void; pa?: boolean },
  seconds = Infinity,
) {
  const audio = cache.get(keyFor(line))?.audio;
  // Distinguish an overlong take from a missing one. A matching short
  // recording can still fit, but reading the same long text again cannot.
  if (audio && audio.samples.length > seconds * audio.sampleRate) return null;
  return audio ? playSamples(audio, delivery) : undefined;
}
