import type { BoothLine } from "@feat/broadcast/booth/types";

import { createClipPlayer } from "../voice/playback";
import { PRIORITY } from "../writer/context";
import type { ClipLibrary } from "./library";
import { isAudio, saveClips } from "./saved";

export interface RecordedVoice {
  /** This line is spoken from recordings. */
  has(line: BoothLine): boolean;
  prepare(line: BoothLine): Promise<void>;
  /** False if the audience never heard all of it. */
  speak(line: BoothLine, signal: AbortSignal): Promise<boolean>;
  /** Fetches the list of recordings, for a booth that is turned on mid-game. */
  warm(): Promise<void>;
  setPaused(paused: boolean): void;
  setVolume(volume: number): void;
  dispose(): void;
}

/** Lines heard before the rest is worth keeping on the device. */
const LINES_BEFORE_SAVING = 12;
/** Between two files saved in the background. */
const QUIET_MS = 400;
const KEEP = 80;
/** How late a line may start. A call that comes after the play is worse than none. */
const GRACE_MS = { call: 900, talk: 2200 };

/** The work, unless it takes too long or the line is called off. */
const inTime = <T>(work: Promise<T>, ms: number, signal: AbortSignal): Promise<T | null> =>
  new Promise((resolve) => {
    const giveUp = () => settle(null);
    const timer = setTimeout(giveUp, ms);
    const settle = (value: T | null) => {
      clearTimeout(timer);
      signal.removeEventListener("abort", giveUp);
      resolve(value);
    };
    if (signal.aborted) return giveUp();
    signal.addEventListener("abort", giveUp, { once: true });
    work.then(settle, giveUp);
  });

export const createRecordedVoice = (
  library: ClipLibrary,
  output: () => AudioNode | null,
  /** Whether the rest of the recordings are saved on the device once a few have been heard. */
  { keep = true }: { keep?: boolean } = {},
): RecordedVoice => {
  const player = createClipPlayer();
  const files = new Map<string, Promise<ArrayBuffer | null>>();
  /** Names said in this game, to be there for the next one between these teams. */
  const names = new Set<string>();
  let heard = 0;
  let gone = false;
  let talking = false;
  let saving = false;
  let saved = false;
  let volume = 1;

  const load = (url: string): Promise<ArrayBuffer | null> => {
    const known = files.get(url);
    if (known) return known;
    let answered = false;
    const file = fetch(url)
      .then((response) => {
        // A server that is busy or in trouble may have it the next time.
        answered = response.ok || response.status === 404 || response.status === 410;
        if (!isAudio(response)) throw new Error(`No recording at ${url}`);
        return response.arrayBuffer().catch((error: unknown) => {
          answered = false;
          throw error;
        });
      })
      .catch(() => {
        files.delete(url);
        // The line is skipped, and the writer picks others from here on.
        void library.lost(url, answered);
        return null;
      });
    files.set(url, file);
    for (const old of files.keys()) {
      if (files.size <= KEEP) break;
      files.delete(old);
    }
    return file;
  };

  const silenced = () => gone || volume === 0;

  /** Waits for a moment when nobody is talking. Turning the announcers off ends the saving. */
  const quiet = async () => {
    do await new Promise((resolve) => setTimeout(resolve, QUIET_MS));
    while (talking && !silenced());
    return !silenced();
  };

  const keepTheRest = async () => {
    if (saved || saving || ++heard < LINES_BEFORE_SAVING) return;
    saving = true;
    const wanted = names.size;
    const known = library.all();
    const urls = known.filter((url) => !library.isName(url) || names.has(url));
    const done = await saveClips({ urls, list: library.list, known }, quiet).catch(() => false);
    // A name said in the meantime is for the next round.
    saved = done && names.size === wanted;
    saving = false;
  };

  /** Every part of the line, or null: half a sentence is worse than none. */
  const parts = async (line: BoothLine, node: AudioNode): Promise<AudioBuffer[] | null> => {
    const found = await Promise.all((line.clips ?? []).map(load));
    if (!found.length || found.includes(null)) return null;
    // Decoding empties the buffer it is given, and a call may be wanted again.
    return Promise.all(found.map((part) => node.context.decodeAudioData(part!.slice(0))));
  };

  return {
    has: (line) => Boolean(line.clips?.length),
    async prepare(line) {
      await Promise.all((line.clips ?? []).map(load));
    },
    async speak(line, signal) {
      const node = output();
      if (!node || silenced()) return false;
      const patience =
        line.within ?? (line.priority >= PRIORITY.call ? GRACE_MS.call : GRACE_MS.talk);
      const clips = await inTime(parts(line, node), patience, signal);
      if (!clips) return false;
      talking = true;
      try {
        for (const clip of clips) {
          if (signal.aborted || silenced()) return false;
          await player.play(clip, node, signal);
        }
      } finally {
        talking = false;
      }
      if (signal.aborted) return false;
      for (const url of line.clips ?? []) {
        if (!library.isName(url) || names.has(url)) continue;
        names.add(url);
        saved = false;
      }
      if (keep) void keepTheRest();
      return true;
    },
    setPaused: (paused) => player.setPaused(paused),
    setVolume(next) {
      volume = Math.sign(next);
      player.setVolume(volume);
      if (volume === 0) player.stop();
    },
    warm: () => library.ready(),
    dispose() {
      gone = true;
      player.stop();
    },
  };
};
