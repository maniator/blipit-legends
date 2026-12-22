import type { BoothLine, BoothRequest, CommentaryWriter } from "@feat/broadcast/booth/types";
import type { PlayEvent } from "@feat/gameplay/context/index";

import type { RecordedVoice } from "../recorded/engine";
import { createPausableTimers, until } from "../voice/pausable";
import { PRIORITY } from "../writer/context";
import type { ClassicPace } from "./requests";
import { classicRequests, openingRequests } from "./requests";

export interface ClassicBooth {
  /** The game begins, or goes on from where it was left. */
  open(event: PlayEvent): void;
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

/**
 * The announcer of the Classic view. There is no picture to keep in step with, so everything about
 * a play is said in one go and the next pitch waits for it.
 */
export const createClassicBooth = (options: ClassicBoothOptions): ClassicBooth => {
  const { writer, voice, audible, onTalking } = options;
  const timers = createPausableTimers();
  let paused = false;
  /** Everything now being said or waiting to be. */
  let floor: { stop: AbortController; turns: number } | null = null;
  let last: Promise<void> = Promise.resolve();

  const perform = async (lines: BoothLine[], after: Promise<void>, signal: AbortSignal) => {
    await after;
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

  /** The next hitter is introduced right after the break here, so he isn't announced in it. */
  const write = (request: BoothRequest) =>
    writer
      .write(request)
      .filter(({ priority }) => request.beat !== "half_break" || priority !== PRIORITY.insight);

  const hush = () => {
    floor?.stop.abort();
    floor = null;
    onTalking(false);
  };

  const say = (requests: BoothRequest[], { cutIn }: { cutIn: boolean }) => {
    // Written even when nobody can hear it: the writer has to know what happened.
    const lines = requests.flatMap((request) => write(request));
    if (cutIn) hush();
    if (lines.length === 0 || !audible()) return;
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
    open(event) {
      writer.reset(event.after);
      say(openingRequests(event), { cutIn: true });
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
      timers.dispose();
      voice.dispose();
    },
  };
};
