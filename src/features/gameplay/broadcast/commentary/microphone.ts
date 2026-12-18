import { deviceLine, devicePair, getDeviceVoices } from "./device";
import { tryNeuralLine, waitForNeuralLine } from "./neural";
import { currentPairing } from "./personalities";
import type { Announcers, CommentaryPlan, Role } from "./types";
import { availableClip, type Clip, playClip, volumeBooth } from "./voiceBank";

interface Turn {
  role: Role;
  energy: CommentaryPlan["energy"];
  clip?: Clip;
  pa?: boolean;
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
type Microphone = { role: Role; cancel?: () => void };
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
  const { role, energy, clip, text, pa } = request;
  const turn: Microphone = { role };
  active = turn;
  // Counts with a matching studio take can go straight to air. A walk-up
  // must fit the current entrance, including when a loading voice misses it.
  const routine = energy === "calm" && clip && currentPairing() === "classic";
  if (text && !pa && !routine && studioVoice(role)) {
    turn.cancel = waitForNeuralLine({ text, role, energy }, () => {
      if (active === turn) deliver(request, turn);
    });
    if (turn.cancel) return;
  }
  deliver(request, turn);
}

function deliver({ role, energy, clip, text, finish, pa }: Turn, turn: Microphone) {
  function done(played: boolean, recorded = false) {
    if (active !== turn) return;
    active = undefined;
    finish(played, recorded);
  }
  const volume = level(role);
  if (pa || studioVoice(role)) {
    const complete = () => done(true);
    if (text)
      turn.cancel = tryNeuralLine({ text, role, energy, pa }, { volume, done: complete, pa });
    // The studio takes are Grant and Tess, including the partner's name
    // in some reads. Never insert their voices into Miles and Dana's booth.
    if (!turn.cancel && clip && currentPairing() === "classic") {
      const alternate = availableClip(`${clip}Alt`);
      const take = alternate && alternateNext.has(clip) ? alternate : clip;
      const ended = () => {
        if (active !== turn) return;
        if (alternate && take === clip) alternateNext.add(clip);
        else alternateNext.delete(clip);
        done(true, true);
      };
      turn.cancel = pa ? playClip(take, volume, ended, true) : playClip(take, volume, ended);
    }
    if (turn.cancel) return;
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
    const utterance = deviceLine(text, {
      voice,
      tone: role === "analyst" ? "analyst" : energy,
      volume,
    });
    if (pa) utterance.rate = 0.98;
    utterance.onend = () => done(true);
    utterance.onerror = () => done(false);
    window.speechSynthesis.speak(utterance);
  } catch {
    done(false);
  }
}
