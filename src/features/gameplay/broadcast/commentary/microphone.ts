import { deviceLine, devicePair } from "./device";
import { tryNeuralLine } from "./neural";
import type { Announcers, CommentaryPlan, Role } from "./types";
import { type Clip, playClip, volumeBooth } from "./voiceBank";

interface Turn {
  role: Role;
  energy: CommentaryPlan["energy"];
  clip?: Clip;
  text?: string;
  finish: (played: boolean) => void;
}

let master = 1;
let channels: Announcers = {
  lead: { voice: "", level: 1 },
  analyst: { voice: "", level: 1 },
};
let active: { role: Role; cancel?: () => void } | undefined;
export const masterVolume = () => master;
export const level = (role: Role) => master * channels[role].level;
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
export function takeMic({ role, energy, clip, text, finish }: Turn) {
  const turn: NonNullable<typeof active> = { role };
  active = turn;
  function done(played: boolean) {
    if (active !== turn) return;
    active = undefined;
    finish(played);
  }
  const volume = level(role);
  if (!channels[role].voice) {
    const complete = () => done(true);
    if (text) turn.cancel = tryNeuralLine({ text, role, energy }, { volume, done: complete });
    if (!turn.cancel && clip) turn.cancel = playClip(clip, volume, complete);
    if (turn.cancel) return;
  }
  if (!text || !window.speechSynthesis?.speak || typeof SpeechSynthesisUtterance === "undefined") {
    done(false);
    return;
  }
  try {
    const utterance = deviceLine(text, {
      voice: devicePair(channels)[role],
      tone: role === "analyst" ? "analyst" : energy,
      volume,
    });
    utterance.onend = () => done(true);
    utterance.onerror = () => done(false);
    window.speechSynthesis.speak(utterance);
  } catch {
    done(false);
  }
}
