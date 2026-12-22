import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import type { Stage } from "@feat/broadcast/timeline/stage";
import { stageAfter } from "@feat/broadcast/timeline/stage";
import type { Cue, Pacing, PlayScript, Shot } from "@feat/broadcast/timeline/types";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";

import { isBigMomentNext } from "./moment";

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

/** A stretch of a play that has already been seen, to be shown again. */
export interface Clip {
  script: PlayScript;
  from: number;
  to: number;
  rate: number;
  /** The shots that were on air, or the replay cameras. */
  look: "live" | "replay";
  /** One camera for the whole clip, whatever `look` says. */
  shot?: Omit<Shot, "t">;
}

/**
 * Who asked for the clips. Highlights bring the sounds of the field and crowd back; the
 * announcers and the crowd carry on over a replay the broadcast starts by itself.
 */
export type ClipKind = "manual" | "auto" | "highlights";

export interface Replay extends Clip {
  time: number;
}

/** Which clip of how many is on screen. */
export interface ClipView {
  kind: ClipKind;
  script: PlayScript;
  index: number;
  count: number;
  /** Covers the cut from one clip to the next. */
  cover: "closing" | "closed" | "open";
  /** The clip has reached the moment its outcome was first known. */
  revealed: boolean;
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
  /** Set while clips are on screen. The same object until something in it changes. */
  clip: ClipView | null;
  canReplay: boolean;
  canSkip: boolean;
  /** Passing over plays unseen until the next big moment. */
  skipping: boolean;
  /** The play after which skipping ahead stopped for a big moment. */
  momentSeq: number | null;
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
/** Seconds a clip starts and ends behind the cover. */
export const COVER = { closed: 0.15, closing: 0.35 } as const;
const HIGHLIGHT_SOUNDS: ReadonlySet<Cue["kind"]> = new Set(["sound", "umpire", "crowd"]);

export interface DirectorFrame {
  script: PlayScript;
  time: number;
  /** Seconds since this script or clip came on. */
  elapsed: number;
  /** Use the replay cameras. */
  replaying: boolean;
  /** The camera to use instead of any other. */
  shot?: Omit<Shot, "t">;
}

export class Director {
  private queue: PlayEvent[] = [];
  private script: PlayScript | null = null;
  private time = 0;
  private nextCue = 0;
  private shownReveal = true;
  private stage: Stage | null = null;
  private clips: readonly Clip[] = [];
  private clipKind: ClipKind = "manual";
  private clipIndex = 0;
  private replayState: Replay | null = null;
  private lastPlay: PlayScript | null = null;
  private paused = false;
  /** A replay asked for while the game is paused still plays. */
  private replayPaused = false;
  private pacing: Pacing;
  private skipping = false;
  /** Plays have gone by since the picture was made. */
  private outdated = false;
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
      clip: null,
      canReplay: false,
      canSkip: false,
      skipping: false,
      momentSeq: null,
    };
  }

  subscribe = (notify: () => void): (() => void) => {
    this.subscribers.add(notify);
    return () => this.subscribers.delete(notify);
  };

  /** Changes only when something a component would render changes. */
  snapshot = (): DirectorSnapshot => this.current;

  /** What to draw this frame. */
  frame(): DirectorFrame | null {
    if (this.replayState) {
      const { script, time, from, look, shot } = this.replayState;
      return { script, time, elapsed: time - from, replaying: look === "replay", shot };
    }
    const { script, time } = this;
    return script ? { script, time, elapsed: time, replaying: false } : null;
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

  private clipView(): ClipView | null {
    const replay = this.replayState;
    if (!replay) return null;
    const { script, time, from, to, rate } = replay;
    const closing = (to - time) / rate < COVER.closing;
    const closed = (time - from) / rate < COVER.closed;
    const next: ClipView = {
      kind: this.clipKind,
      script,
      index: this.clipIndex,
      count: this.clips.length,
      cover: closed ? "closed" : closing ? "closing" : "open",
      revealed: time >= script.revealAt,
    };
    const { clip } = this.current;
    const keys = Object.keys(next) as (keyof ClipView)[];
    return clip && keys.every((key) => next[key] === clip[key]) ? clip : next;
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
      clip: this.clipView(),
      canReplay: this.lastPlay !== null && (this.script !== this.lastPlay || this.shownReveal),
      canSkip: this.playing,
      skipping: this.skipping,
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
    if (this.skipping) this.passOver();
    if (this.pacing === "instant") this.settleAll();
    while (this.queue.length > MAX_QUEUE) this.settleOne(this.queue.shift()!);
    if (!this.playing) this.startNext();
    this.revealManagerMoves();
    this.publish();
  }

  private reset(event: PlayEvent): void {
    this.listener.onFlush?.();
    this.queue = [];
    this.standBy(event);
    this.clearClips();
    this.lastPlay = null;
    this.skipping = false;
    this.publish({ revealed: null, revealedSeq: event.seq, momentSeq: null });
  }

  /**
   * Players in their places until the first play arrives, which can take a while when the game
   * waits for a manager. Nothing in it is news, so it is over before it starts.
   */
  standBy(event: PlayEvent): void {
    const pacing = this.pacing === "instant" ? "realistic" : this.pacing;
    this.script = buildPlayScript(event, { stage: null, pacing });
    this.time = this.script.duration;
    this.nextCue = this.script.cues.length;
    this.shownReveal = true;
    this.stage = null;
    this.outdated = false;
  }

  /** Makes an outcome public without showing how it happened. */
  private settleOne(event: PlayEvent): void {
    this.stage = null;
    this.outdated = true;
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
    const joining = !this.script || this.script.event.kind === "session";
    const stage = joining ? this.stage : stageAfter(this.script!, this.time);
    this.script = buildPlayScript(event, { stage, pacing: this.pacing });
    this.time = 0;
    this.nextCue = 0;
    this.shownReveal = false;
    this.listener.onScript?.(this.script);
  }

  /** Moves presentation time on by `dt` real seconds. */
  advance(dt: number): void {
    if (dt <= 0) return;
    if (this.replayState) {
      if (!this.replayPaused) this.advanceReplay(dt);
      this.publish();
      return;
    }
    if (this.paused) return;
    let left = Math.min(dt, MAX_STEP) * RATE[this.pacing];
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
      this.listener.onCue?.(cue, script, this.time - cue.t);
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
    this.listener.onFlush?.();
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

  /**
   * Settles plays unseen, as fast as they arrive, until the situation calls for watching. Judged
   * from what has already happened, never from what comes next.
   */
  skipAhead(): void {
    if (this.skipping || this.current.revealed?.after.gameOver) return;
    this.endReplay();
    this.skipping = true;
    // It belongs to a part of the game the viewer has left behind.
    this.lastPlay = null;
    this.publish({ momentSeq: null });
    this.passOver();
    // Plays that were already waiting when it stopped are shown as usual.
    if (!this.skipping && !this.playing) this.startNext();
    this.publish();
  }

  /** Goes back to showing plays, from wherever the game is now. */
  stopSkipping(): void {
    if (!this.skipping) return;
    this.skipping = false;
    const last = this.current.revealed;
    if (last && this.outdated) this.standBy({ ...last, kind: "session", before: last.after });
    this.publish();
  }

  private passOver(): void {
    if (this.playing) {
      const { event } = this.script!;
      this.skipCurrent();
      this.lastPlay = null;
      this.stopIfTime(event);
    }
    while (this.skipping && this.queue.length > 0) {
      const event = this.queue.shift()!;
      this.settleOne(event);
      this.stopIfTime(event);
    }
  }

  private stopIfTime(event: PlayEvent): void {
    const moment = isBigMomentNext(event);
    if (moment || event.after.gameOver) this.stopSkipping();
    if (moment) this.publish({ momentSeq: event.seq });
  }

  setPaused(paused: boolean): void {
    if (paused) this.stopSkipping();
    if (paused !== this.paused) this.replayPaused = paused;
    this.paused = paused;
    this.revealManagerMoves();
    this.publish();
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
    const [from, to] = this.lastPlay.highlight;
    this.playClips([{ script: this.lastPlay, from, to, rate: REPLAY_RATE, look: "replay" }]);
  }

  /**
   * Shows plays the audience already knows, one after another, while the live clock stands
   * still. Never reveals anything, whatever is in the clips.
   */
  playClips(clips: readonly Clip[], kind: ClipKind = "manual"): void {
    if (!clips.length) return;
    if (kind !== "auto") this.listener.onFlush?.();
    this.replayPaused = false;
    this.clips = clips;
    this.clipKind = kind;
    this.showClip(0);
    this.publish();
  }

  private showClip(index: number): void {
    const clip = this.clips[index];
    this.clipIndex = index;
    this.replayState = { ...clip, time: clip.from };
  }

  /** Jumps to another clip. Past the last one, back to live. */
  skipClip(step: 1 | -1): void {
    if (!this.replayState) return;
    const index = Math.max(0, this.clipIndex + step);
    if (index >= this.clips.length) {
      this.endReplay();
      return;
    }
    if (this.clipKind !== "auto") this.listener.onFlush?.();
    this.showClip(index);
    this.publish();
  }

  private advanceReplay(dt: number): void {
    const replay = this.replayState!;
    const time = replay.time + Math.min(dt, 0.25) * replay.rate;
    if (this.clipKind === "highlights") this.emitClipCues(replay, time);
    if (time < replay.to) this.replayState = { ...replay, time };
    else if (this.clipIndex + 1 < this.clips.length) this.showClip(this.clipIndex + 1);
    else this.endReplay();
  }

  private emitClipCues({ script, time: last }: Replay, now: number): void {
    for (const cue of script.cues)
      if (cue.t > last && cue.t <= now && HIGHLIGHT_SOUNDS.has(cue.kind))
        this.listener.onCue?.(cue, script, now - cue.t);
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

  private clearClips(): void {
    this.replayState = null;
    this.clips = [];
    this.clipIndex = 0;
  }

  endReplay(): void {
    if (!this.replayState) return;
    // Bat, ball and crowd of a highlight must not ring on over the live picture.
    if (this.clipKind === "highlights") this.listener.onFlush?.();
    this.clearClips();
    this.publish();
  }
}
