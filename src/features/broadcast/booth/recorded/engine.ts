import type { BoothLine } from "@feat/broadcast/booth/types";

import { createClipPlayer } from "../voice/playback";
import type { ClipLibrary } from "./library";
import { saveClips } from "./saved";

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

export const createRecordedVoice = (
  library: ClipLibrary,
  output: () => AudioNode | null,
): RecordedVoice => {
  const player = createClipPlayer();
  const files = new Map<string, Promise<ArrayBuffer | null>>();
  let heard = 0;
  let gone = false;
  let talking = false;
  let volume = 1;

  const load = (url: string): Promise<ArrayBuffer | null> => {
    const known = files.get(url);
    if (known) return known;
    const file = fetch(url)
      .then((response) => {
        // Unknown paths answer with the app's own page.
        const audio = response.headers.get("content-type")?.startsWith("audio/");
        if (!response.ok || !audio) throw new Error(`No recording at ${url}`);
        return response.arrayBuffer();
      })
      .catch(() => {
        files.delete(url);
        // The line is skipped, and from here on the writer picks from what the device has.
        void library.useSavedOnly();
        return null;
      });
    files.set(url, file);
    for (const old of files.keys()) {
      if (files.size <= KEEP) break;
      files.delete(old);
    }
    return file;
  };

  /** Waits for a moment when nobody is talking and nothing is about to be fetched. */
  const quiet = async () => {
    do await new Promise((resolve) => setTimeout(resolve, QUIET_MS));
    while (talking && !gone);
    if (gone) throw new Error("The broadcast is over");
  };

  return {
    has: (line) => Boolean(line.clips?.length),
    async prepare(line) {
      await Promise.all((line.clips ?? []).map(load));
    },
    async speak(line, signal) {
      const node = output();
      if (!node || volume === 0) return false;
      const parts = await Promise.all((line.clips ?? []).map(load));
      talking = true;
      try {
        for (const part of parts) {
          if (!part || signal.aborted) return false;
          // Decoding empties the buffer it is given, and a call may be wanted again.
          const audio = await node.context.decodeAudioData(part.slice(0)).catch(() => null);
          if (!audio) return false;
          await player.play(audio, node, signal);
        }
      } finally {
        talking = false;
      }
      if (++heard === LINES_BEFORE_SAVING) {
        void saveClips(library.all(), quiet).catch(() => undefined);
      }
      return !signal.aborted;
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
