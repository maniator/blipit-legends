import type { BoothBeat } from "@blipit/scene3d/timeline/types";
import type {
  Announcer,
  BoothLine,
  BoothRequest,
  CommentaryWriter,
  VoiceEngine,
} from "@feat/broadcast/booth/types";

import { createPausableTimers } from "./voice/pausable";
import { PRIORITY } from "./writer/context";

export interface BoothConductorOptions {
  writer: CommentaryWriter;
  engine: VoiceEngine;
  /** The line now being said, for captions. Null when the booth falls quiet. */
  onLine?: (line: BoothLine | null) => void;
}

/**
 * Runs the booth against the broadcast clock. Lines are written and synthesized as soon as a
 * play is scripted, but only spoken when its cue arrives, so nothing is said early and there is
 * never a backlog: a new cue replaces whatever was still waiting to be said.
 */
export interface BoothConductor {
  /** Hand over a play's booth requests, in airing order, when its script is built. */
  plan(requests: BoothRequest[]): void;
  /**
   * Resolves when the audio for a play's lines is ready, or after `timeoutMs`. Worth awaiting
   * once, before the first pitch, while the model warms up.
   */
  whenPrepared(seq: number, timeoutMs: number): Promise<void>;
  /**
   * Resolves when the booth can be heard, or after `timeoutMs`. Hold the opening shot for this,
   * so the welcome is not lost while voices load or the browser is still blocking sound.
   */
  whenReady(timeoutMs: number): Promise<void>;
  /** The clock reached a booth cue of the play with this `event.seq`. */
  cue(seq: number, beat: BoothBeat): void;
  /** Whether these words are still to be said during the play with this `event.seq`. */
  expects(seq: number, text: string): boolean;
  /** Skip, seek or view change: go quiet now and forget everything planned. */
  flush(): void;
  setPaused(paused: boolean): void;
  isSpeaking(): boolean;
  dispose(): void;
}

interface Planned {
  seq: number;
  beat: BoothBeat;
  lines: BoothLine[];
  cancel: AbortController;
  prepared: Promise<unknown>[];
}

/** How long the first words of a broadcast wait for a voice that is still starting. */
const OPENING_PATIENCE_MS = 8000;
const TURN_MS = 260;
const SAME_SPEAKER_MS = 140;
/** How long an important line may finish before the next call cuts in. */
export const finishMs = (priority: number): number =>
  priority >= PRIORITY.call ? 2000 : priority >= PRIORITY.setup ? 1400 : 0;

export const createBoothConductor = (options: BoothConductorOptions): BoothConductor => {
  const { writer, engine, onLine } = options;
  const timers = createPausableTimers();
  let planned: Planned[] = [];
  /** The beat on the air. Its `turn` controller drops lines not yet begun. */
  let onAir: { turn: AbortController; voice: AbortController; priority: number } | null = null;
  let last: Promise<void> = Promise.resolve();
  let lastSpeaker: Announcer | null = null;
  let generation = 0;
  let opened = false;

  const patiently = async (
    work: (signal: AbortSignal) => Promise<unknown>,
    ms: number,
    stop?: AbortSignal,
  ) => {
    const settled = new AbortController();
    const finish = () => settled.abort();
    stop?.addEventListener("abort", finish, { once: true });
    if (stop?.aborted) finish();
    await Promise.race([work(settled.signal), timers.wait(ms, settled.signal)]);
    stop?.removeEventListener("abort", finish);
    finish();
  };

  /** Tells whether a line that began with this cue would now come too late. */
  const lateness = (lines: BoothLine[], signal: AbortSignal) => {
    const late = new Set<BoothLine>();
    for (const line of lines)
      if (line.within !== undefined)
        void timers.wait(line.within, signal).then(() => late.add(line));
    const cued = performance.now();
    /** What the voice gets to hear: only the time that is left, not all of it over again. */
    const inTime = (line: BoothLine): BoothLine =>
      line.within === undefined
        ? line
        : { ...line, within: Math.max(0, line.within - (performance.now() - cued)) };
    return { isLate: (line: BoothLine) => late.has(line), inTime };
  };

  const perform = async (beat: Planned, after: Promise<void>, turn: AbortController) => {
    const { isLate, inTime } = lateness(beat.lines, turn.signal);
    await after;
    if (!opened) {
      const voiced = (signal: AbortSignal) =>
        engine.whenReady(signal).then(() => Promise.all(beat.prepared));
      await patiently(voiced, OPENING_PATIENCE_MS, turn.signal);
      if (!turn.signal.aborted) opened = true;
    }
    let heard = false;
    for (const line of beat.lines) {
      // Nobody answers a remark the audience never heard.
      if (line.reply && !heard) continue;
      const gap = line.speaker === lastSpeaker ? SAME_SPEAKER_MS : TURN_MS;
      if (lastSpeaker) await timers.wait(gap, turn.signal);
      if (turn.signal.aborted) break;
      if (isLate(line)) continue;
      const voice = new AbortController();
      const me = { turn, voice, priority: line.priority };
      onAir = me;
      lastSpeaker = line.speaker;
      onLine?.(line);
      heard = await engine.speak(inTime(line), voice.signal);
      if (onAir === me) onAir = null;
    }
    if (!onAir) onLine?.(null);
    beat.cancel.abort();
  };

  /** Make room for a new beat: drop what has not started, and cut in only when it matters. */
  const yieldFloor = (lines: BoothLine[]) => {
    currentTurn?.abort();
    const speaking = onAir;
    if (!speaking) return;
    const patience = finishMs(speaking.priority);
    // What would be late by then is left out, so nobody is cut off for it.
    let dropped = false;
    const incoming = lines.filter(({ within = Infinity, reply }) => {
      dropped = within <= patience || (dropped && reply === true);
      return !dropped;
    });
    if (!incoming.some(({ priority }) => priority >= PRIORITY.call)) return;
    if (patience === 0) speaking.voice.abort();
    else void timers.wait(patience, speaking.voice.signal).then(() => speaking.voice.abort());
  };
  let currentTurn: AbortController | null = null;

  return {
    plan(requests) {
      const batch = requests.map(
        (request): Planned => ({
          seq: request.event.seq,
          beat: request.beat,
          lines: writer.write(request),
          cancel: new AbortController(),
          prepared: [],
        }),
      );
      // Planned again after a change: the new words take the place of the old ones.
      const isStale = (old: Planned) =>
        batch.some(({ seq, beat }) => seq === old.seq && beat === old.beat);
      planned.filter(isStale).forEach((old) => old.cancel.abort());
      planned = planned.filter((old) => !isStale(old));
      planned.push(...batch);
      // Calls first: if synthesis falls behind, it is the small talk that goes missing.
      for (const essential of [true, false]) {
        for (const { lines, cancel, prepared } of batch) {
          for (const line of lines) {
            if (line.priority >= PRIORITY.setup === essential) {
              prepared.push(engine.prepare(line, cancel.signal));
            }
          }
        }
      }
    },
    async whenPrepared(seq, timeoutMs) {
      const pending = planned.filter((p) => p.seq === seq).flatMap((p) => p.prepared);
      await patiently(() => Promise.all(pending), timeoutMs);
    },
    whenReady: (timeoutMs) => patiently((signal) => engine.whenReady(signal), timeoutMs),
    cue(seq, beat) {
      const index = planned.findIndex((p) => p.seq === seq && p.beat === beat);
      if (index < 0) return;
      // Anything planned earlier has missed its moment.
      planned.slice(0, index).forEach((missed) => missed.cancel.abort());
      const next = planned[index];
      planned = planned.slice(index + 1);
      if (next.lines.length === 0) return;
      writer.aired?.(beat);
      yieldFloor(next.lines);
      const turn = new AbortController();
      currentTurn = turn;
      const mine = generation;
      last = perform(next, last, turn).catch(() => {
        if (mine === generation) onLine?.(null);
      });
    },
    expects: (seq, text) =>
      planned.some((beat) => beat.seq === seq && beat.lines.some((line) => line.text === text)),
    flush() {
      generation++;
      planned.forEach((p) => p.cancel.abort());
      planned = [];
      currentTurn?.abort();
      onAir?.voice.abort();
      onAir = null;
      lastSpeaker = null;
      onLine?.(null);
    },
    setPaused(paused) {
      timers.setPaused(paused);
      engine.setPaused(paused);
    },
    isSpeaking: () => onAir !== null,
    dispose() {
      this.flush();
      timers.dispose();
    },
  };
};
