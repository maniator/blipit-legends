import type { Announcer, BoothLine, Energy, VoiceEngine } from "@feat/broadcast/booth/types";

import { estimateSeconds } from "../writer/words";
import { createPausableTimers, until } from "./pausable";

/** The phone's or computer's own voices: the labeled fallback when studio voices cannot run. */

// Microsoft joins some names to a word, as in "AndrewMultilingual". The codes are Google's.
const MALE =
  /\b(guy|davis|tony|david|mark|aaron|alex|tom|evan|nathan|reed|eddy|daniel|rishi|george|ryan|james|andrew|brian|christopher|eric|roger|steffan|william|liam|arthur|gordon|oliver|male)(multilingual)?\b|en-us-x-(iol|iom|tpd)\b/i;
const FEMALE =
  /\b(aria|jenny|samantha|zira|ava|allison|susan|nicky|joelle|emma|michelle|ana|hazel|sonia|libby|karen|moira|tessa|kate|serena|martha|catherine|heera|neerja|female)(multilingual)?\b|en-us-x-(tpc|iob|iog|tpf|sfg)\b/i;
/** Apple's joke voices, and the ones that sound like a robot. */
const NOVELTY =
  /\b(albert|bad news|bahh|bells|boing|bubbles|cellos|fred|good news|jester|organ|ralph|superstar|trinoids|whisper|wobble|zarvox)\b/i;
const POLISHED = /natural|neural|premium|enhanced|siri|google/i;

const RATE: Record<Energy, number> = { calm: 1, engaged: 1.05, excited: 1.14, electric: 1.2 };
const PITCH: Record<Energy, number> = { calm: 1, engaged: 1.02, excited: 1.08, electric: 1.12 };

/** Longest a line may take to begin, on a browser known to report beginnings. */
const START_MS = 5000;
/** Lines lost in a row before giving up on the chosen voice and taking the browser's default. */
const VOICE_CHANCES = 2;

/** "held" means a pause cut the line off, so it is owed again. */
type Outcome = "heard" | "lost" | "held";

const labelOf = ({ name, voiceURI = "" }: SpeechSynthesisVoice): string => `${name} ${voiceURI}`;

const isKnownMale = (voice: SpeechSynthesisVoice): boolean => MALE.test(labelOf(voice));

/**
 * What tells the two announcers apart when the device has one voice for both. A voice is never
 * lowered: a woman's voice brought down to a man's sounds like a robot.
 */
export const registerFor = (
  speaker: Announcer,
  voices: Record<Announcer, SpeechSynthesisVoice | null>,
): number => {
  const mine = voices[speaker];
  if (speaker === "play_by_play" || !mine || mine !== voices.play_by_play) return 1;
  return isKnownMale(mine) ? 1.15 : 1.1;
};

export const pickDeviceVoices = (
  voices: SpeechSynthesisVoice[],
): Record<Announcer, SpeechSynthesisVoice | null> => {
  const anyEnglish = voices.filter((v) => /^en/i.test(v.lang) && !NOVELTY.test(v.name));
  const american = anyEnglish.filter((v) => /^en[-_]US/i.test(v.lang));
  const english = american.length ? american : anyEnglish;
  const best = (matches: RegExp, avoid: RegExp, from = english) =>
    [...from]
      .filter((v) => !avoid.test(labelOf(v)) || matches.test(labelOf(v)))
      .map((v) => ({
        v,
        score: (matches.test(labelOf(v)) ? 4 : 0) + (POLISHED.test(v.name) ? 2 : 0),
      }))
      .sort((a, b) => b.score - a.score)[0]?.v ?? null;
  // "Female" contains no whole word "male", so the two patterns never both match a label.
  // A man with another accent is still a better Walt than a voice that may be a woman's.
  const men = (from: SpeechSynthesisVoice[]) => from.filter(isKnownMale);
  const lead =
    best(MALE, FEMALE, men(english)) ?? best(MALE, FEMALE, men(anyEnglish)) ?? best(MALE, FEMALE);
  const walt = lead ?? english[0] ?? null;
  // Jim is a man too. Walt's own voice a little higher suits him better than a woman's would.
  const isMan = walt !== null && isKnownMale(walt);
  const others = (from: SpeechSynthesisVoice[]) => men(from).filter((v) => v !== walt);
  const partner = best(MALE, FEMALE, others(english)) ?? best(MALE, FEMALE, others(anyEnglish));
  // Without a man to raise, a voice nobody can place may still tell the two apart.
  const unplaced = (v: SpeechSynthesisVoice) => v !== walt && !FEMALE.test(labelOf(v));
  const stranger = isMan ? null : (english.find(unplaced) ?? anyEnglish.find(unplaced) ?? null);
  return { play_by_play: walt, color: partner ?? stranger ?? walt };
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
      const installed = synth.getVoices();
      const picked = pickDeviceVoices(installed);
      // A browser that will not speak in our choice speaks in its own.
      const own = installed.find((v) => v.default) ?? null;
      const voices = trustVoice ? picked : { play_by_play: own, color: own };
      const voice = voices[line.speaker];
      const utterance = new SpeechSynthesisUtterance(line.text);
      utterance.voice = trustVoice ? voice : null;
      // The browser's own voice may be another language's, but the words are English.
      utterance.lang = voice && /^en/i.test(voice.lang) ? voice.lang : "en-US";
      utterance.rate = RATE[line.energy];
      utterance.pitch = PITCH[line.energy] * registerFor(line.speaker, voices);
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
