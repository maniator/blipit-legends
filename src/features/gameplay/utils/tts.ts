import { commentaryInterval } from "@feat/gameplay/broadcast/commentary/pacing";
import type { CommentaryPlan } from "@feat/gameplay/broadcast/commentary/types";
import { playClip, volumeBooth } from "@feat/gameplay/broadcast/commentary/voiceBank";
import { SPEED_FAST, SPEED_SLOW } from "@feat/gameplay/components/GameControls/constants";

const synth = window.speechSynthesis;
let volume = 1;
let rate = 1.12;
let lead: SpeechSynthesisVoice | undefined;
let analyst: SpeechSynthesisVoice | undefined;

/** Prefer the system's local English default. Avoid mixing in a network voice
 * just to distinguish speakers on devices with only one installed voice. */
function pickVoices() {
  let voices: SpeechSynthesisVoice[] | undefined;
  try {
    voices = synth?.getVoices?.();
  } catch {
    // Partial browser implementations can still speak with the default voice.
    voices = undefined;
  }
  const english = Array.isArray(voices) ? voices.filter((v) => /^en(?:[-_]|$)/i.test(v.lang)) : [];
  const installed = english.filter((v) => v.localService);
  const available = installed.length ? installed : english;
  lead =
    available.find((v) => v.default) ??
    available.find((v) => /natural|enhanced|premium/i.test(v.name)) ??
    available.find((v) => /^en[-_]US$/i.test(v.lang)) ??
    available.find((v) => /\bmale\b/i.test(v.name)) ??
    available[0];
  analyst =
    available.find((v) => v.voiceURI !== lead?.voiceURI && v.lang === lead?.lang) ??
    available.find((v) => v.voiceURI !== lead?.voiceURI) ??
    lead;
}

pickVoices();
synth?.addEventListener?.("voiceschanged", pickVoices);

let cancelClip: (() => void) | undefined;
let active: SpeechSynthesisUtterance | undefined;
let timer: ReturnType<typeof setTimeout> | undefined;
let watchdog: ReturnType<typeof setTimeout> | undefined;
let batch: string[] = [];
let ignoreStaleFlags = false;

function clearSpeech() {
  active = undefined;
  const stop = cancelClip;
  cancelClip = undefined;
  stop?.();
  clearTimeout(timer);
  clearTimeout(watchdog);
  timer = watchdog = undefined;
  batch = [];
}

export function cancelAnnouncements() {
  // Invalidate callbacks first. Some engines deliver an end event during cancel.
  clearSpeech();
  synth?.cancel?.();
  ignoreStaleFlags = Boolean(synth?.speaking || synth?.pending);
}

export function setAnnouncementVolume(value: number) {
  volume = Math.max(0, Math.min(1, value));
  volumeBooth(volume);
  if (!volume) cancelAnnouncements();
}

export const getAnnouncementVolume = (): number => volume;

/** Keep pacing intelligible. At Fast the planner also trims routine calls. */
export function setSpeechRate(intervalMs: number) {
  const clamped = Math.max(SPEED_FAST, Math.min(SPEED_SLOW, commentaryInterval(intervalMs)));
  rate = 1 + 0.26 * ((SPEED_SLOW - clamped) / (SPEED_SLOW - SPEED_FAST));
}

export function isSpeechPending(): boolean {
  const busy = Boolean(synth?.speaking || synth?.pending);
  if (!busy) ignoreStaleFlags = false;
  return timer !== undefined || isAnnouncementPlaying() || (busy && !ignoreStaleFlags);
}

/** The field mix should stay audible while the scheduler awaits a play's
 * outcome. Duck only while an utterance is with the speech engine. */
export const isAnnouncementPlaying = (): boolean =>
  active !== undefined || cancelClip !== undefined;

export const canAnnounce = () => !isSpeechPending();

const delivery = {
  calm: { rate: 0.98, pitch: 0.99 },
  normal: { rate: 1, pitch: 1.03 },
  excited: { rate: 1.06, pitch: 1.12 },
  analyst: { rate: 0.94, pitch: 0.94 },
};

function speak(plan: CommentaryPlan, second = false) {
  timer = undefined;
  function finish(recorded: boolean) {
    if (second || (!plan.analysis && !(recorded && plan.recordings?.analysis))) {
      clearSpeech();
      return;
    }
    const next = recorded ? plan : { ...plan, recordings: undefined };
    timer = setTimeout(() => speak(next, true), plan.energy === "excited" ? 400 : 260);
  }
  const clip = second ? plan.recordings?.analysis : plan.recordings?.call;
  if (clip) {
    const stop = playClip(clip, volume, () => {
      if (stop !== cancelClip) return;
      cancelClip = undefined;
      finish(true);
    });
    if (stop) {
      cancelClip = stop;
      return;
    }
  }
  if (
    (second && !plan.analysis) ||
    !synth?.speak ||
    typeof SpeechSynthesisUtterance === "undefined"
  ) {
    clearSpeech();
    return;
  }
  try {
    const voice = second ? analyst : lead;
    const tone = delivery[second ? "analyst" : plan.energy];
    const utterance = new SpeechSynthesisUtterance(second ? plan.analysis : plan.call);
    utterance.lang = voice?.lang ?? "en-US";
    if (voice) utterance.voice = voice;
    utterance.rate = rate * tone.rate;
    utterance.pitch = tone.pitch;
    utterance.volume = volume;
    active = utterance;
    utterance.onend = () => {
      if (active !== utterance) return;
      active = undefined;
      finish(false);
    };
    utterance.onerror = () => {
      if (active === utterance) cancelAnnouncements();
    };
    synth.speak(utterance);
  } catch {
    // Speech can be blocked by browser policy. Never strand the pitch timer.
    cancelAnnouncements();
  }
}

/** A single exchange owns the speech channel. Only hand the browser one
 * utterance at a time. Release even a stalled engine before autoplay's 8 s cap. */
export function speakCommentary(plan: CommentaryPlan): void {
  if (
    !volume ||
    (!plan.recordings && (!synth?.speak || typeof SpeechSynthesisUtterance === "undefined"))
  )
    return;
  if (isSpeechPending()) cancelAnnouncements();
  // A winding play may itself take several seconds before the call is due.
  watchdog = setTimeout(cancelAnnouncements, plan.delayMs + 7600);
  if (plan.delayMs) timer = setTimeout(() => speak(plan), plan.delayMs);
  else speak(plan);
}

/** Compatibility for callers without structured simulation events. Raw log
 * messages are never interleaved with a live play or an analyst handoff. */
export function announce(message: string, opts?: { preprocessor?: (text: string) => string }) {
  if (!volume || watchdog !== undefined) return;
  const processed = opts?.preprocessor ? opts.preprocessor(message) : message;
  const text = processed
    .replace(/={2,}/g, "")
    .replace(/^[\s\-|]+$/, "")
    .trim();
  if (!text) return;
  batch.push(text);
  if (batch.length > 6) batch.shift();
  if (timer === undefined)
    timer = setTimeout(() => {
      const call = batch.join(". ");
      batch = [];
      timer = undefined;
      speakCommentary({ call, energy: "normal", delayMs: 0 });
    }, 50);
}
