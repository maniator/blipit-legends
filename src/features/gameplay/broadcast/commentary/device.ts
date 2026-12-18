import { SPEED_FAST, SPEED_SLOW } from "@feat/gameplay/components/GameControls/constants";

import { commentaryInterval } from "./pacing";
import type { Announcers, CommentaryPlan, Role } from "./types";

const synth = window.speechSynthesis;
const listeners = new Set<() => void>();
let voices: SpeechSynthesisVoice[] = [];
let rate = 1;

export const getDeviceVoices = () => voices;
export function subscribeVoices(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

// Prefer installed US English voices. Some engines report en_US. Never add a
// network voice just to distinguish speakers if local voices are available.
function refresh() {
  let available: SpeechSynthesisVoice[] = [];
  try {
    available = synth?.getVoices?.().filter((v) => /^en(?:[-_]|$)/i.test(v.lang)) ?? [];
  } catch {
    // An engine can still accept an en-US utterance with the default voice.
  }
  const installed = available.filter((v) => v.localService);
  const pool = installed.length ? installed : available;
  const american = pool.filter((v) => /^en[-_]US(?:[-_]|$)/i.test(v.lang));
  voices = american.length ? american : pool;
  for (const listener of listeners) listener();
}

refresh();
synth?.addEventListener?.("voiceschanged", refresh);

// Web Speech does not expose gender or quality. These are only tie-breakers
// for the automatic setting, never changes to the user's explicit selections.
function rank(voice: SpeechSynthesisVoice, role: Role) {
  const preferred =
    role === "lead" ? /\b(male|david|mark|guy|alex)\b/i : /\b(female|zira|samantha|jenny|ava)\b/i;
  return (
    (preferred.test(voice.name) ? 4 : 0) +
    (/natural|enhanced|premium|neural/i.test(voice.name) ? 2 : 0) +
    Number(voice.default)
  );
}

export function devicePair(channels: Announcers) {
  const chosen = (role: Role) => voices.find((v) => v.voiceURI === channels[role].voice);
  function automatic(role: Role, other?: SpeechSynthesisVoice) {
    return (
      voices
        .filter((v) => v.voiceURI !== other?.voiceURI)
        .sort((a, b) => rank(b, role) - rank(a, role))[0] ?? other
    );
  }
  const lead = chosen("lead") ?? automatic("lead", chosen("analyst"));
  return { lead, analyst: chosen("analyst") ?? automatic("analyst", lead) };
}

/** Faster games also omit routine calls. Keep device delivery intelligible. */
export function setSpeechRate(intervalMs: number) {
  const clamped = Math.max(SPEED_FAST, Math.min(SPEED_SLOW, commentaryInterval(intervalMs)));
  rate = 1 + 0.22 * ((SPEED_SLOW - clamped) / (SPEED_SLOW - SPEED_FAST));
}

const delivery = {
  calm: { rate: 0.97, pitch: 0.98 },
  normal: { rate: 1, pitch: 1 },
  excited: { rate: 1.04, pitch: 1.07 },
  analyst: { rate: 0.95, pitch: 0.96 },
};

interface DeviceLine {
  voice?: SpeechSynthesisVoice;
  volume: number;
  tone: CommentaryPlan["energy"] | "analyst";
}

export function deviceLine(text: string, { voice, volume, tone }: DeviceLine) {
  const line = new SpeechSynthesisUtterance(text);
  line.lang = voice?.lang ?? "en-US";
  if (voice) line.voice = voice;
  line.volume = volume;
  line.rate = rate * delivery[tone].rate;
  line.pitch = delivery[tone].pitch;
  return line;
}
