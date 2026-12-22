import type { Announcer, BoothLine, Energy, VoiceEngine } from "@feat/broadcast/booth/types";

import { estimateSeconds } from "../writer/words";
import { createPausableTimers, until } from "./pausable";

/** The phone's or computer's own voices: the labeled fallback when studio voices cannot run. */

const MALE = /\b(guy|davis|tony|david|mark|aaron|alex|fred|tom|evan|nathan|reed|eddy|male)\b/i;
const FEMALE = /\b(aria|jenny|samantha|zira|ava|allison|susan|nicky|joelle|female)\b/i;
const POLISHED = /natural|neural|premium|enhanced|siri|google/i;

const RATE: Record<Energy, number> = { calm: 1, engaged: 1.05, excited: 1.14, electric: 1.2 };
const PITCH: Record<Energy, number> = { calm: 1, engaged: 1.02, excited: 1.08, electric: 1.12 };

/** Longest a line may take to begin, on a browser known to report beginnings. */
const START_MS = 5000;
/** Lines lost in a row before giving up on the chosen voice and taking the browser's default. */
const VOICE_CHANCES = 2;

/** "held" means a pause cut the line off, so it is owed again. */
type Outcome = "heard" | "lost" | "held";

export const pickDeviceVoices = (
  voices: SpeechSynthesisVoice[],
): Record<Announcer, SpeechSynthesisVoice | null> => {
  const american = voices.filter((v) => /^en[-_]US/i.test(v.lang));
  const english = american.length ? american : voices.filter((v) => /^en/i.test(v.lang));
  const best = (matches: RegExp, avoid: RegExp) =>
    [...english]
      .filter((v) => !avoid.test(v.name) || matches.test(v.name))
      .map((v) => ({ v, score: (matches.test(v.name) ? 4 : 0) + (POLISHED.test(v.name) ? 2 : 0) }))
      .sort((a, b) => b.score - a.score)[0]?.v ?? null;
  // "Female" contains no whole word "male", so the two patterns never both match a label.
  const lead = best(MALE, FEMALE);
  const partner = best(FEMALE, MALE) ?? english.find((v) => v !== lead) ?? null;
  return { play_by_play: lead ?? english[0] ?? null, color: partner ?? lead ?? null };
};

export const hasDeviceVoice = (): boolean =>
  typeof speechSynthesis !== "undefined" && typeof SpeechSynthesisUtterance !== "undefined";

/** Phones refuse to speak until the page has been touched. Older browsers cannot tell us. */
const maySpeak = (): boolean => navigator.userActivation?.hasBeenActive ?? true;

export const createDeviceEngine = (): VoiceEngine => {
  const synth = window.speechSynthesis;
  const timers = createPausableTimers();
  const current = new Set<{ cancel: () => void; hold: () => void }>();
  let volume = 1;
  let paused = false;
  let reportsStart = false;
  let lost = 0;
  let trustVoice = true;

  const utter = (line: BoothLine, signal: AbortSignal): Promise<Outcome> =>
    new Promise((resolve) => {
      const voices = pickDeviceVoices(synth.getVoices());
      const voice = voices[line.speaker];
      const utterance = new SpeechSynthesisUtterance(line.text);
      utterance.voice = trustVoice ? voice : null;
      utterance.lang = voice?.lang ?? "en-US";
      utterance.rate = RATE[line.energy];
      // With a single installed voice, pitch is what tells the two announcers apart.
      const shared = voices.play_by_play === voices.color;
      const register = !shared ? 1 : line.speaker === "color" ? 1.18 : 0.88;
      utterance.pitch = PITCH[line.energy] * register;
      utterance.volume = volume;
      const watchdog = new AbortController();
      let began = false;
      const done = (outcome: Outcome) => {
        utterance.onend = utterance.onerror = null;
        watchdog.abort();
        signal.removeEventListener("abort", cancel);
        current.delete(entry);
        if (began) lost = 0;
        resolve(outcome);
      };
      // Settle first: some browsers report the end of the utterance from inside `cancel`.
      const stop = (outcome: Outcome) => {
        done(outcome);
        synth.cancel();
      };
      const cancel = () => stop("lost");
      // Holding the utterance also keeps Chrome from collecting it before its events arrive.
      const entry = { utterance, cancel, hold: () => stop("held") };
      utterance.onstart = () => {
        began = true;
        reportsStart = true;
      };
      utterance.onend = () => done("heard");
      const fail = () => {
        if (++lost >= VOICE_CHANCES) trustVoice = false;
        stop("lost");
      };
      utterance.onerror = () => fail();
      signal.addEventListener("abort", cancel, { once: true });
      current.add(entry);
      synth.speak(utterance);
      // Clears a pause left behind by anything else; Chrome ignores `resume` until it has a line.
      synth.resume();
      // Some browsers never report the end of an utterance.
      const limit = estimateSeconds(line.text) * 2000 + 2500;
      void timers.wait(limit, watchdog.signal).then(() => {
        if (watchdog.signal.aborted) return;
        if (began) stop("heard");
        else fail();
      });
      if (reportsStart)
        void timers.wait(START_MS, watchdog.signal).then(() => {
          if (!watchdog.signal.aborted && !began) fail();
        });
    });

  const holdAll = () => current.forEach(({ hold }) => hold());

  // Phones cut speech off when the viewer switches apps, sometimes without telling the page.
  const onVisibility = () => {
    if (document.hidden) holdAll();
    // Clear whatever the browser still thinks it is saying, so the next line starts clean.
    else synth.cancel();
  };
  document.addEventListener("visibilitychange", onVisibility);

  return {
    kind: "device",
    whenReady: (signal) =>
      until(() => volume === 0 || (synth.getVoices().length > 0 && maySpeak()), signal),
    prepare: async () => undefined,
    async speak(line, signal) {
      if (signal.aborted) return false;
      if (volume === 0) {
        await timers.wait(estimateSeconds(line.text) * 1000, signal);
        return !signal.aborted;
      }
      let outcome: Outcome = "held";
      while (outcome === "held") {
        await until(() => !paused && !document.hidden, signal);
        if (signal.aborted) return false;
        outcome = await utter(line, signal);
      }
      return outcome === "heard";
    },
    // Never `synth.pause()`: Chrome drops the matching `resume` when no line is being spoken,
    // and every later line then waits forever. A line cut off by a pause is said again instead.
    setPaused(next) {
      paused = next;
      timers.setPaused(next);
      if (next) holdAll();
    },
    setVolume(next) {
      volume = Math.max(0, Math.min(1, next));
      if (volume === 0) current.forEach(({ cancel }) => cancel());
    },
    dispose() {
      document.removeEventListener("visibilitychange", onVisibility);
      current.forEach(({ cancel }) => cancel());
      timers.dispose();
    },
  };
};
