import { deviceLine, devicePair, getDeviceVoices } from "./device";
import { tryNeuralLine, waitForNeuralLine } from "./neural";
import { isPerformance, type LocalFlight } from "./performance";
import type { Announcers, CommentaryPlan, Role } from "./types";
import { availableClip, type Clip, playClip, volumeBooth } from "./voiceBank";

interface Turn {
  deadline?: number;
  scoreReply?: boolean;
  role: Role;
  energy: CommentaryPlan["energy"];
  clip?: Clip;
  localFlight?: LocalFlight;
  pa?: boolean;
  /** Only allow a native PA reading when it fits without using the rest. */
  devicePA?: { text: string; startMs: number };
  text?: string;
  finish: (played: boolean, recorded?: boolean) => void;
}

// Rotate only equivalent signed-off takes. Skips, auditions and failed
// decodes never advance a play's alternate, or touch the simulator's RNG.
const alternateNext = new Set<Clip>();
let master = 1;
let channels: Announcers = {
  lead: { voice: "", level: 1 },
  analyst: { voice: "", level: 1 },
};
type Microphone = { role: Role; finish: Turn["finish"]; cancel?: () => void };
let active: Microphone | undefined;
export const masterVolume = () => master;
export const level = (role: Role) => master * channels[role].level;
export const studioVoice = (role: Role) => !channels[role].voice;
export const onAir = () => Boolean(active);

export function updateMix(volume: number, next = channels) {
  const changed = active && channels[active.role].voice !== next[active.role].voice;
  master = Math.max(0, Math.min(1, volume));
  channels = next;
  if (active) volumeBooth(level(active.role));
  // Native speech engines don't consistently support changing a playing
  // utterance's volume. Muting always stops it, even on those devices.
  return !master || changed || (active && !level(active.role));
}

export function closeMic() {
  const old = active;
  active = undefined;
  old?.cancel?.();
  window.speechSynthesis?.cancel?.();
}

/** One mic, one callback. Even synchronous stop/end events from a previous
 * browser voice or Web Audio node cannot finish a newer turn. */
export function takeMic(request: Turn) {
  const { role, energy, clip, text, pa, finish } = request;
  const turn: Microphone = {
    role,
    finish(played, recorded = false) {
      if (active !== turn) return;
      active = undefined;
      finish(played, recorded);
    },
  };
  active = turn;
  // These readings carry the performance. Never let a plain rendition
  // replace one because the worker won a race, or wait before the reveal.
  const directed =
    request.localFlight ?? (isPerformance(clip) && availableClip(clip, timeLeft(request)));
  if (!pa && studioVoice(role) && directed) {
    turn.cancel = playClip(directed, level(role), () => turn.finish(true, true));
    if (turn.cancel) return;
    // A missing or suspended bank can still have a working local renderer.
    request = { ...request, clip: undefined };
  }
  // Counts with a matching studio take can go straight to air. A walk-up
  // must fit the current entrance, including when a loading voice misses it.
  const routine = energy === "calm" && request.clip && availableClip(request.clip);
  if (text && !pa && !routine && studioVoice(role)) {
    turn.cancel = waitForNeuralLine(
      { text, role, energy },
      () => {
        if (active === turn) deliver(request, turn);
      },
      request.scoreReply ? timeLeft(request) * 1000 : 0,
    );
    if (turn.cancel) return;
  }
  deliver(request, turn);
}

function timeLeft({ deadline = Infinity }: Turn) {
  // Measure after any wait on the worker, including the handoff and the
  // preceding speaker. Leave one mixer tick for the final consonant.
  return (deadline - performance.now() - 120) / 1000;
}

function deliver(request: Turn, turn: Microphone) {
  const { role, energy, clip, text, pa } = request;
  const done = turn.finish;
  const volume = level(role);
  const remaining = timeLeft(request);
  if (remaining <= 0) return done(false);
  if (pa || studioVoice(role)) {
    const complete = () => done(true);
    const local = text
      ? tryNeuralLine({ text, role, energy, pa }, { volume, done: complete, pa }, remaining)
      : undefined;
    turn.cancel = local ?? undefined;
    if (!turn.cancel && clip) {
      const alternate = availableClip(`${clip}Alt`, remaining);
      const primary = availableClip(clip, remaining);
      const take = alternate && (alternateNext.has(clip) || !primary) ? alternate : primary;
      if (!take) return done(false);
      const ended = () => {
        if (active !== turn) return;
        if (alternate && take === clip) alternateNext.add(clip);
        else alternateNext.delete(clip);
        done(true, true);
      };
      turn.cancel = pa ? playClip(take, volume, ended, true) : playClip(take, volume, ended);
    }
    if (turn.cancel) return;
    if (local === null || (pa && !request.devicePA)) return done(false);
  }
  if (!text || !window.speechSynthesis?.speak || typeof SpeechSynthesisUtterance === "undefined") {
    done(false);
    return;
  }
  try {
    const pair = devicePair(channels);
    const voice = pa
      ? getDeviceVoices().find(
          (candidate) =>
            candidate.localService &&
            /^en[-_]US$/i.test(candidate.lang) &&
            candidate.voiceURI !== pair.lead?.voiceURI &&
            candidate.voiceURI !== pair.analyst?.voiceURI,
        )
      : pair[role];
    if (pa && !voice) return done(false);
    const utterance = deviceLine(request.devicePA?.text ?? text, {
      voice,
      tone: role === "analyst" ? "analyst" : energy,
      volume,
    });
    if (request.devicePA) {
      utterance.rate = 0.98;
      // A cold voice can remain queued for seconds. Revoke the slot before
      // it can start an introduction that the next pitch would interrupt.
      const limit = setTimeout(() => {
        if (active !== turn) return;
        window.speechSynthesis.cancel();
        done(false);
      }, request.devicePA.startMs);
      turn.cancel = utterance.onstart = () => clearTimeout(limit);
    }
    utterance.onend = () => done(true);
    utterance.onerror = () => done(false);
    window.speechSynthesis.speak(utterance);
  } catch {
    done(false);
  }
}
