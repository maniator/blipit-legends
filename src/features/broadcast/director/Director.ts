import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import type { Stage } from "@feat/broadcast/timeline/stage";
import { stageAfter } from "@feat/broadcast/timeline/stage";
import type { Cue, Pacing, PlayScript } from "@feat/broadcast/timeline/types";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { appLog } from "@shared/utils/logger";

/**
 * Owns presentation time. Events go in as the simulator produces them; scripts, cues and the
 * moment each outcome becomes public come out, always in order and each exactly once.
 */
export interface DirectorListener {
  /** A play is about to be shown; prepare commentary for it. */
  onScript?(script: PlayScript): void;
  /** `late` is how many seconds ago the cue should have happened. */
  onCue?(cue: Cue, script: PlayScript, late: number): void;
  /** Stop anything scheduled or sounding: skip, replay, seek, speed change to instant. */
  onFlush?(): void;
}

export interface Replay {
  from: number;
  to: number;
  time: number;
  rate: number;
}

export interface DirectorSnapshot {
  /** Sequence number of the last event the audience has seen the outcome of. */
  revealedSeq: number;
  /** Latest play with a public outcome. */
  revealed: PlayEvent | null;
  /** Nothing left to show: the simulator may continue. */
  settled: boolean;
  /** The latest public outcome is still being played out: runners on their way, a trot. */
  unfolding: boolean;
  paused: boolean;
  replaying: boolean;
  canReplay: boolean;
  canSkip: boolean;
}

/** Clock rate for each pace. Realistic plays at life speed. */
export const RATE: Record<Pacing, number> = { realistic: 1, brisk: 1.1, fast: 1.9, instant: 1 };
/** Beyond this many waiting plays the oldest are settled without being shown. */
const MAX_QUEUE = 8;
/** A hidden tab may wake once a second or less; never swallow more than this at once. */
const MAX_STEP = 5;
const REPLAY_RATE = 0.5;
/** Moves a manager makes between plays. They spoil nothing, so they can be public at once. */
const isManagerMove = ({ kind }: PlayEvent): boolean =>
  kind === "pitching_change" || kind === "pinch_hitter" || kind === "defensive_shift";

/**
 * The game waits for this picture, so a fault in how one play is shown or sounds must cost no more
 * than that: the play's outcome still becomes public and the next one still comes.
 */
const attempt = <T>(what: string, work: () => T): T | null => {
  try {
    return work();
  } catch (error) {
    appLog.error(`[broadcast] ${what} failed:`, error);
    return null;
  }
};

export class Director {
  private queue: PlayEvent[] = [];
  private script: PlayScript | null = null;
  private time = 0;
  private nextCue = 0;
  private shownReveal = true;
  private stage: Stage | null = null;
  private replayState: Replay | null = null;
  private lastPlay: PlayScript | null = null;
  private paused = false;
  /** A replay asked for while the game is paused still plays. */
  private replayPaused = false;
  private pacing: Pacing;
  private fromStands = false;
  private subscribers = new Set<() => void>();
  private current: DirectorSnapshot;

  constructor(
    pacing: Pacing,
    private readonly listener: DirectorListener = {},
    revealedSeq = 0,
  ) {
    this.pacing = pacing;
    this.current = {
      revealedSeq,
      revealed: null,
      settled: true,
      unfolding: false,
      paused: false,
      replaying: false,
      canReplay: false,
      canSkip: false,
    };
  }

  subscribe = (notify: () => void): (() => void) => {
    this.subscribers.add(notify);
    return () => this.subscribers.delete(notify);
  };

  /** Changes only when something a component would render changes. */
  snapshot = (): DirectorSnapshot => this.current;

  /** What to draw this frame. */
  /** `rate` is how many seconds of play go by in each of the viewer's. */
  frame(): { script: PlayScript; time: number; replaying: boolean; rate: number } | null {
    if (this.replayState && this.lastPlay) {
      const { time, rate } = this.replayState;
      return { script: this.lastPlay, time, replaying: true, rate };
    }
    if (!this.script) return null;
    return { script: this.script, time: this.time, replaying: false, rate: RATE[this.pacing] };
  }

  replay(): Replay | null {
    return this.replayState;
  }

  private get playing(): boolean {
    return this.script !== null && this.time < this.script.duration;
  }

  /** Everything not fully shown yet, in order. */
  private waiting(): PlayEvent[] {
    return this.playing ? [this.script!.event, ...this.queue] : this.queue;
  }

  /**
   * A paused game acts nothing out, yet a manager may make several changes in a row. Each counts
   * as soon as it is made; it is still shown and announced when play resumes.
   */
  private revealManagerMoves(): void {
    if (!this.paused) return;
    for (const event of this.waiting()) {
      if (event.seq <= this.current.revealedSeq) continue;
      if (!isManagerMove(event)) return;
      this.publish({ revealed: event, revealedSeq: event.seq });
    }
  }

  private publish(patch: Partial<DirectorSnapshot> = {}): void {
    const next: DirectorSnapshot = {
      ...this.current,
      ...patch,
      settled: this.waiting().every(
        (event) => this.paused && event.seq <= (patch.revealedSeq ?? this.current.revealedSeq),
      ),
      unfolding: this.playing && this.shownReveal,
      paused: this.paused,
      replaying: this.replayState !== null,
      canReplay: this.lastPlay !== null && (this.script !== this.lastPlay || this.shownReveal),
      canSkip: this.playing,
    };
    const keys = Object.keys(next) as (keyof DirectorSnapshot)[];
    if (keys.every((key) => next[key] === this.current[key])) return;
    this.current = next;
    this.subscribers.forEach((notify) => notify());
  }

  enqueue(events: readonly PlayEvent[]): void {
    for (const event of events) {
      if (event.kind === "session") {
        // A different game: nothing already on screen belongs to it.
        this.reset(event);
        continue;
      }
      this.queue.push(event);
    }
    if (this.pacing === "instant") this.settleAll();
    while (this.queue.length > MAX_QUEUE) this.settleOne(this.queue.shift()!);
    while (!this.playing && this.queue.length > 0) this.startNext();
    this.revealManagerMoves();
    this.publish();
  }

  private reset(event: PlayEvent): void {
    attempt("stopping the sound", () => this.listener.onFlush?.());
    this.queue = [];
    this.standBy(event);
    this.replayState = null;
    this.lastPlay = null;
    this.publish({ revealed: null, revealedSeq: event.seq });
  }

  /**
   * Players in their places until the first play arrives, which can take a while when the game
   * waits for a manager. Nothing in it is news, so it is over before it starts.
   */
  standBy(event: PlayEvent): void {
    const pacing = this.pacing === "instant" ? "realistic" : this.pacing;
    this.script = attempt("setting the field", () =>
      buildPlayScript(event, { stage: null, pacing, fromStands: this.fromStands }),
    );
    this.time = this.script?.duration ?? 0;
    this.nextCue = this.script?.cues.length ?? 0;
    this.shownReveal = true;
    this.stage = null;
  }

  /** Makes an outcome public without showing how it happened. */
  private settleOne(event: PlayEvent): void {
    this.stage = null;
    this.makePublic(event);
  }

  /** Never steps back: a change made during a pause is public before its turn comes. */
  private makePublic(event: PlayEvent): void {
    const known = event.seq <= this.current.revealedSeq;
    this.publish(known ? {} : { revealed: event, revealedSeq: event.seq });
  }

  private settleAll(): void {
    if (this.script && this.playing) this.skipCurrent();
    this.queue.splice(0).forEach((event) => this.settleOne(event));
  }

  private startNext(): void {
    const event = this.queue.shift();
    if (!event || this.pacing === "instant") return;
    const { script: last, time, pacing, fromStands } = this;
    const script = attempt("building a play", () => {
      const joining = !last || last.event.kind === "session";
      return buildPlayScript(event, {
        stage: joining ? this.stage : stageAfter(last, time),
        pacing,
        fromStands,
      });
    });
    if (!script) {
      // Whoever comes next takes their places afresh, not where this play would have left them.
      const { seq, after, inning, battingTeam } = event;
      this.standBy({ kind: "session", seq, before: after, after, inning, battingTeam });
      this.makePublic(event);
      return;
    }
    this.script = script;
    this.time = 0;
    this.nextCue = 0;
    this.shownReveal = false;
    attempt("preparing a play", () => this.listener.onScript?.(script));
  }

  /** Moves presentation time on by `dt` real seconds. */
  advance(dt: number): void {
    if (dt <= 0) return;
    if (this.replayState) {
      if (!this.replayPaused) this.advanceReplay(dt);
      return;
    }
    if (this.paused) return;
    let left = Math.min(dt, MAX_STEP) * RATE[this.pacing];
    // Nothing to show at all, not even players in their places: go on to what is waiting.
    while (!this.script && this.queue.length > 0) this.startNext();
    while (this.script) {
      const wasPlaying = this.playing;
      const room = wasPlaying ? this.script.duration - this.time : left;
      const step = Math.min(left, room);
      this.time += step;
      left -= step;
      this.emitCues();
      // Players keep idling on the last script while the simulator or a manager thinks.
      if (this.playing || this.queue.length === 0) break;
      this.startNext();
    }
    this.publish();
  }

  private emitCues(): void {
    const { script } = this;
    if (!script) return;
    while (this.nextCue < script.cues.length && script.cues[this.nextCue].t <= this.time) {
      const cue = script.cues[this.nextCue++];
      if (cue.kind === "reveal") this.reveal(script);
      const late = this.time - cue.t;
      attempt(`a ${cue.kind} cue`, () => this.listener.onCue?.(cue, script, late));
    }
  }

  private reveal(script: PlayScript): void {
    if (this.shownReveal) return;
    this.shownReveal = true;
    const { event } = script;
    if (event.kind === "pitch" || event.kind === "steal") this.lastPlay = script;
    this.makePublic(event);
  }

  private skipCurrent(): void {
    const { script } = this;
    if (!script) return;
    attempt("stopping the sound", () => this.listener.onFlush?.());
    this.time = script.duration;
    this.nextCue = script.cues.length;
    this.reveal(script);
  }

  /** Ends the current play at once; its outcome becomes public. */
  skip(): void {
    if (this.replayState) this.endReplay();
    if (this.playing) this.skipCurrent();
    this.publish();
  }

  setPaused(paused: boolean): void {
    if (paused !== this.paused) this.replayPaused = paused;
    this.paused = paused;
    this.revealManagerMoves();
    this.publish();
  }

  /** Counts from the next play on: the one being shown is already cast. */
  setFromStands(fromStands: boolean): void {
    this.fromStands = fromStands;
  }

  setPacing(pacing: Pacing): void {
    if (pacing === this.pacing) return;
    this.pacing = pacing;
    if (pacing === "instant") {
      this.endReplay();
      this.settleAll();
      this.stage = null;
    }
    this.publish();
  }

  startReplay(): void {
    if (!this.lastPlay || !this.current.canReplay) return;
    attempt("stopping the sound", () => this.listener.onFlush?.());
    const [from, to] = this.lastPlay.highlight;
    this.replayPaused = false;
    this.replayState = { from, to, time: from, rate: REPLAY_RATE };
    this.publish();
  }

  private advanceReplay(dt: number): void {
    const replay = this.replayState!;
    const time = replay.time + Math.min(dt, 0.25) * replay.rate;
    if (time >= replay.to) {
      this.endReplay();
      return;
    }
    this.replayState = { ...replay, time };
  }

  seekReplay(position: number): void {
    if (!this.replayState) return;
    const { from, to } = this.replayState;
    const time = from + (to - from) * Math.min(0.999, Math.max(0, position));
    this.replayState = { ...this.replayState, time };
  }

  setReplayRate(rate: number): void {
    if (this.replayState) this.replayState = { ...this.replayState, rate };
  }

  endReplay(): void {
    if (!this.replayState) return;
    this.replayState = null;
    this.publish();
  }
}
