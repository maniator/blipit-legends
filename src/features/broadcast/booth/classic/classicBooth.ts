import type { BoothLine, BoothRequest, CommentaryWriter } from "@feat/broadcast/booth/types";
import type { PlayEvent } from "@feat/gameplay/context/index";

import type { RecordedVoice } from "../recorded/engine";
import { sentencesOf } from "../recorded/library";
import { createPausableTimers, until } from "../voice/pausable";
import type { ClassicPace } from "./requests";
import { classicRequests, openingRequests } from "./requests";

export interface ClassicBooth {
  /** The game begins, or goes on from where it was left. On Fast that goes without saying. */
  open(event: PlayEvent, pace: ClassicPace): void;
  /** Calls what just happened. Whatever is still being said gives way to a pitch. */
  call(events: readonly PlayEvent[], pace: ClassicPace): void;
  /** Goes quiet, in the middle of a word if need be. */
  hush(): void;
  setPaused(paused: boolean): void;
  dispose(): void;
}

export interface ClassicBoothOptions {
  writer: CommentaryWriter;
  voice: RecordedVoice;
  /** Sound is allowed. Before the first tap on the page it may not be, and then nobody waits. */
  audible: () => boolean;
  onTalking: (talking: boolean) => void;
}

const BREATH_MS = 180;
/** How long a recording may take to arrive. The game waits for it, so there is time. */
const ARRIVAL_MS = 4000;

/** Leaves out a sentence that was said a moment ago, about the same play. */
const sayOnce = (lines: BoothLine[]): BoothLine[] => {
  const said = new Set<string>();
  return lines.flatMap((line) => {
    const sentences = sentencesOf(line.text);
    const { clips = [] } = line;
    const isNew = sentences.map((words) => !said.has(words) && said.add(words) !== null);
    if (isNew.every(Boolean)) return [line];
    // Performed in one breath, it can only be said whole.
    if (clips.length !== sentences.length) return isNew.some(Boolean) ? [line] : [];
    const text = sentences.filter((_, i) => isNew[i]).join(" ");
    return text ? [{ ...line, text, clips: clips.filter((_, i) => isNew[i]) }] : [];
  });
};

/**
 * The announcers of the Classic view. There is no picture to keep in step with, so everything about
 * a play is said in one go and the next pitch waits for it.
 */
export const createClassicBooth = (options: ClassicBoothOptions): ClassicBooth => {
  const { writer, voice, audible, onTalking } = options;
  const timers = createPausableTimers();
  let paused = false;
  let gone = false;
  /** Everything now being said or waiting to be. */
  let floor: { stop: AbortController; turns: number } | null = null;
  let last: Promise<void> = Promise.resolve();

  const perform = async (lines: BoothLine[], after: Promise<void>, signal: AbortSignal) => {
    await after;
    if (signal.aborted) return;
    // The rest arrives while the first is being said.
    const arrived = lines.map((line) => voice.prepare(line));
    for (const [i, line] of lines.entries()) {
      if (i > 0) await timers.wait(BREATH_MS, signal);
      await Promise.race([arrived[i], timers.wait(ARRIVAL_MS, signal)]);
      await until(() => !paused, signal);
      if (signal.aborted || !audible()) break;
      await voice.speak(line, signal);
    }
  };

  const hush = () => {
    floor?.stop.abort();
    floor = null;
    // Another booth may have the floor by now.
    if (!gone) onTalking(false);
  };

  const say = (requests: BoothRequest[], { cutIn }: { cutIn: boolean }) => {
    // Written even when nobody can hear it: the writer has to know what happened.
    const lines = sayOnce(requests.flatMap((request) => writer.write(request)));
    if (cutIn) hush();
    if (gone || lines.length === 0 || !audible()) return;
    const mine = (floor ??= { stop: new AbortController(), turns: 0 });
    mine.turns++;
    onTalking(true);
    last = perform(lines, last, mine.stop.signal)
      .catch(() => undefined)
      .then(() => {
        mine.turns--;
        if (floor === mine && mine.turns === 0) hush();
      });
  };

  return {
    open(event, pace) {
      writer.reset(event.after);
      say(pace === "quick" ? [] : openingRequests(event), { cutIn: true });
    },
    call(events, pace) {
      const played = events.some(({ kind }) => kind === "pitch" || kind === "steal");
      say(
        events.flatMap((event) => classicRequests(event, pace)),
        { cutIn: played },
      );
    },
    hush,
    setPaused(next) {
      paused = next;
      timers.setPaused(next);
      voice.setPaused(next);
    },
    dispose() {
      hush();
      gone = true;
      timers.dispose();
      voice.dispose();
    },
  };
};
