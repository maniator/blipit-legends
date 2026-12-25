import type { BoothBeat, Cue, Pacing, PregameMoment, Shot } from "@blipit/scene3d/timeline/types";
import type { State } from "@feat/gameplay/context/index";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { isSubstitution } from "@feat/gameplay/context/playEvents";
import { appLog } from "@shared/utils/logger";

import { buildPlayScript } from "../timeline/buildScript";
import type { PitchingPlans } from "../timeline/bullpen";
import type { SavedPlayerLooks } from "../timeline/physique";
import type { PlayScript } from "../timeline/playScript";
import { actAt } from "../timeline/playScript";
import { buildPregame, isUntouched } from "../timeline/pregame";
import type { Stage } from "../timeline/stage";
import { stageAfter } from "../timeline/stage";

/**
 * Owns presentation time. Events go in as the simulator produces them; scripts, cues and the
 * moment each outcome becomes public come out, always in order and each exactly once.
 */
export interface DirectorListener {
  /** A play is about to be shown; prepare commentary for it. */
  onScript?(script: PlayScript): void;
  /** `late` is how many seconds ago the cue should have happened. */
  onCue?(cue: Cue, script: PlayScript, late: number): void;
  /** A play has been shown to its end. Clips handed back are shown before the next one. */
  onOver?(script: PlayScript): readonly Clip[] | null;
  /** A play that is cut away from before it is over, and when. Asked as the play begins. */
  cutAway?(script: PlayScript): number | null;
  /** That moment has come. Clips handed back are shown now, while the play goes on unseen. */
  onCutAway?(script: PlayScript): readonly Clip[] | null;
  /** A clip has reached a moment the announcers talk over. */
  onTalk?(beat: BoothBeat, script: PlayScript): void;
  /** Something changed during the introductions: what is still to be said has to be written again. */
  onRevised?(script: PlayScript, time: number): void;
  /** Whether this game may have introductions. Without an answer, any game may. */
  mayIntroduce?(state: State): boolean;
  /** Whether someone will be heard reading this game's batting orders. */
  readsLineups?(state: State): boolean;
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
  /** Seconds of the viewer's that the last picture stands still. */
  hold?: number;
  /** When in the play the announcers speak up. */
  talk?: readonly { t: number; beat: BoothBeat }[];
  /** Draw the strike zone and the way of the pitch. */
  zone?: boolean;
}

/**
 * Who asked for the clips. Highlights bring the sounds of the field and crowd back; the
 * announcers and the crowd carry on over a replay the broadcast starts by itself.
 */
export type ClipKind = "manual" | "auto" | "highlights";

export interface Replay extends Clip {
  time: number;
  /** Seconds the last picture has stood so far. */
  held: number;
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
  /**
   * The play on screen, once its pitch has got to the plate, until the next play begins. At Fast,
   * where that comes too soon to read anything, until the same batter's next pitch gets there.
   * Its outcome may not be public yet, so tell no more of it than the pitch itself.
   */
  thrown: PlayEvent | null;
  /** Nothing left to show: the simulator may continue. */
  settled: boolean;
  /** The latest public outcome is still being played out: runners on their way, a trot. */
  unfolding: boolean;
  paused: boolean;
  replaying: boolean;
  /** The picture is about to cut away to a replay the broadcast chose to show. */
  replayComing: boolean;
  /** Set during the introductions before the first pitch, with what they have on the screen. */
  pregame: PregameMoment | null;
  /** Set while clips are on screen. The same object until something in it changes. */
  clip: ClipView | null;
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
const isManagerMove = (event: PlayEvent): boolean =>
  isSubstitution(event) || event.kind === "defensive_shift";
/** Seconds from the end of a play to its automatic replay, while something covers the cut. */
export const REPLAY_COMES_IN = 0.4;
/** Seconds of a play kept for after a replay that ran in front of it. */
const LAST_MOMENT = 0.05;
/** Seconds a clip starts and ends behind the cover. */
export const COVER = { closed: 0.15, closing: 0.35 } as const;
/** Real seconds in which a second press of Skip still means the introductions, not the first pitch. */
const ONE_PRESS = 0.8;
const BEFORE_THE_FIRST: PregameMoment = { t: 0, board: null };
const HIGHLIGHT_SOUNDS: ReadonlySet<Cue["kind"]> = new Set(["sound", "umpire", "player", "crowd"]);

export interface DirectorFrame {
  script: PlayScript;
  time: number;
  /** Seconds since this script or clip came on. */
  elapsed: number;
  /** Set for clips: the last moment they show. */
  until?: number;
  /** Seconds of play in each second of the viewer's. */
  rate: number;
  /** Use the replay cameras. */
  replaying: boolean;
  /** The camera to use instead of any other. */
  shot?: Omit<Shot, "t">;
  /** Draw the strike zone and the way of the pitch. */
  zone?: boolean;
  /** This play is cut away from, to be shown again. */
  shownAgain?: boolean;
}

/** Whether `next` belongs to the turn at bat that `last` left open. */
const sameTurn = (last: PlayEvent | null, next: PlayEvent): boolean => {
  if (last?.kind !== "pitch" && last?.kind !== "steal") return false;
  if (next.kind !== "pitch" && next.kind !== "steal") return false;
  const ended = last.kind === "pitch" && last.result !== null && next.kind !== "steal";
  return !ended && last.batterId === next.batterId && last.pitcherId === next.pitcherId;
};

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
  /** When to leave the play on the air for a replay. */
  private cutAt = Infinity;
  /** A replay was planned in the middle of this play when it began. */
  private shownAgain = false;
  private shownReveal = true;
  private stage: Stage | null = null;
  private clips: readonly Clip[] = [];
  private clipKind: ClipKind = "manual";
  private clipIndex = 0;
  private replayState: Replay | null = null;
  private coming: { clips: readonly Clip[]; left: number } | null = null;
  /** The play goes on behind the replay, as it does behind one on television. */
  private goesOn = false;
  /** The last play whose end has been announced. */
  private over: PlayScript | null = null;
  private lastPlay: PlayScript | null = null;
  private paused = false;
  /** A replay asked for while the game is paused still plays. */
  private replayPaused = false;
  private pacing: Pacing;
  private fromStands = false;
  private plans: PitchingPlans | undefined;
  private saved: SavedPlayerLooks | undefined;
  /** Real seconds since the introductions were skipped. */
  private sinceIntro = Infinity;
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
      thrown: null,
      settled: true,
      unfolding: false,
      paused: false,
      replaying: false,
      replayComing: false,
      pregame: null,
      clip: null,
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
  frame(): DirectorFrame | null {
    if (this.replayState) {
      const { script, time, from, to, rate, look, shot, zone } = this.replayState;
      const replaying = look === "replay";
      return { script, time, elapsed: time - from, until: to, replaying, rate, shot, zone };
    }
    const { script, time } = this;
    if (!script) return null;
    const { shownAgain } = this;
    const act = actAt(script, time);
    return { ...act, elapsed: act.time, replaying: false, rate: RATE[this.pacing], shownAgain };
  }

  replay(): Replay | null {
    return this.replayState;
  }

  private get playing(): boolean {
    return this.script !== null && this.time < this.script.duration;
  }

  /** The broadcast is still introducing the teams. */
  private get introducing(): boolean {
    return this.playing && this.script!.boards !== undefined;
  }

  private moment(): PregameMoment | null {
    if (!this.introducing) return null;
    return this.script!.boards!.filter(({ t }) => t <= this.time).pop() ?? BEFORE_THE_FIRST;
  }

  /** Everything not fully shown yet, in order. */
  private waiting(): PlayEvent[] {
    return this.playing ? [this.script!.event, ...this.queue] : this.queue;
  }

  /**
   * A paused game acts nothing out, yet a manager may make several changes in a row. Each counts
   * as soon as it is made; it is still shown and announced when play resumes. The same goes for
   * the introductions, which go on with the new player in them. One who comes in before being
   * introduced simply is in the lineup, so nothing about that is acted out later.
   */
  private revealManagerMoves(): void {
    if (!this.paused && !this.introducing) return;
    for (const event of this.waiting()) {
      if (event.seq <= this.current.revealedSeq) continue;
      if (!isManagerMove(event)) return;
      this.publish({ revealed: event, revealedSeq: event.seq });
      if (!this.introducing) continue;
      if (this.queue[0] === event && this.isStillToCome(event)) {
        this.queue.shift();
        this.recast(event.after);
      } else this.reviseIntroductions(event.after);
    }
  }

  private clipView(): ClipView | null {
    const replay = this.replayState;
    if (!replay) return null;
    const { script, time, from, to, rate, hold = 0, held } = replay;
    const closing = (to - time) / rate + hold - held < COVER.closing;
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

  private thrown({ thrown, revealed, revealedSeq }: DirectorSnapshot): PlayEvent | null {
    if (this.replayState) {
      const { script, time } = this.replayState;
      // The live play goes on behind a replay; its pitch belongs to the picture that comes back.
      const known = this.clipKind !== "highlights" || time >= (script.thrownAt ?? Infinity);
      return known ? script.event : null;
    }
    const { script } = this;
    // What is not acted out counts as thrown once its outcome is public.
    if (!script || script.event.seq < revealedSeq) return revealed;
    if (this.time >= (script.thrownAt ?? Infinity)) return script.event;
    return this.pacing === "fast" && sameTurn(thrown, script.event) ? thrown : null;
  }

  private publish(patch: Partial<DirectorSnapshot> = {}): void {
    const next: DirectorSnapshot = {
      ...this.current,
      ...patch,
      settled: this.waiting().every(
        (event) => this.paused && event.seq <= (patch.revealedSeq ?? this.current.revealedSeq),
      ),
      unfolding: this.playing && this.shownReveal && !this.introducing,
      pregame: this.moment(),
      paused: this.paused,
      replaying: this.replayState !== null,
      replayComing: this.coming !== null,
      clip: this.clipView(),
      canReplay: this.lastPlay !== null && (this.script !== this.lastPlay || this.shownReveal),
      canSkip: this.playing,
    };
    next.thrown = this.thrown(next);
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
    // With a replay on its way the last picture stays up, or the next would flash past.
    while (!this.playing && !this.coming && this.queue.length > 0) this.startNext();
    this.revealManagerMoves();
    this.publish();
  }

  private reset(event: PlayEvent): void {
    attempt("stopping the sound", () => this.listener.onFlush?.());
    this.queue = [];
    this.standBy(event);
    this.clearClips();
    this.lastPlay = null;
    this.publish({ revealed: null, revealedSeq: event.seq });
    // The event comes from the game before. This one starts where the event leaves off.
    this.introduce({ ...event, before: event.after });
  }

  /**
   * Players in their places until the first play arrives, which can take a while when the game
   * waits for a manager. Nothing in it is news, so it is over before it starts.
   */
  standBy(event: PlayEvent): void {
    const pacing = this.pacing === "instant" ? "realistic" : this.pacing;
    this.script = attempt("setting the field", () =>
      buildPlayScript(event, {
        stage: null,
        pacing,
        fromStands: this.fromStands,
        plans: this.plans,
        saved: this.saved,
      }),
    );
    this.time = this.script?.duration ?? 0;
    this.cutAt = Infinity;
    this.shownAgain = false;
    this.nextCue = this.script?.cues.length ?? 0;
    this.shownReveal = true;
    this.stage = null;
  }

  /**
   * Introduces the pitchers and the batting orders while both sides warm up. Only for a game in
   * which nothing has happened yet, and never over a decision that is waiting for the manager.
   * The simulator waits until it is over or skipped, and the first pitch is a play of its own.
   */
  introduce(event: PlayEvent): void {
    const { before } = event;
    const waiting = this.introducing ? this.queue : this.waiting();
    if (!isUntouched(before) || before.pendingDecision || !waiting.every(isManagerMove)) return;
    if (this.listener.mayIntroduce?.(before) === false) return;
    const script = this.pregameOf(event);
    if (!script) return;
    if (this.playing) attempt("stopping the sound", () => this.listener.onFlush?.());
    // Moves made while the voices were loading are in the lineup by now.
    const move = waiting.at(-1);
    this.queue = [];
    if (move) this.makePublic(move);
    this.script = script;
    this.time = 0;
    this.nextCue = 0;
    this.shownReveal = true;
    attempt("preparing the introductions", () => this.listener.onScript?.(script));
    this.publish();
  }

  private pregameOf(event: PlayEvent): PlayScript | null {
    const { pacing, fromStands, plans, saved, listener } = this;
    if (pacing === "instant") return null;
    return attempt("introducing the teams", () => {
      const read = listener.readsLineups?.(event.before);
      return buildPregame(event, { pacing, fromStands, plans, read, saved });
    });
  }

  /** Whether the part of the introductions that names this player has not begun. */
  private isStillToCome(event: PlayEvent): boolean {
    if (!isSubstitution(event)) return false;
    const isTheirs = ({ board }: PregameMoment) =>
      event.kind === "pitching_change"
        ? board?.kind === "title"
        : board?.kind === "lineup" && board.team === event.team;
    const part = this.script!.boards!.find(isTheirs);
    // The starters are on the screen before anybody talks about them.
    const began = event.kind === "pitching_change" ? this.beatAt("starters") : null;
    const from = began ?? part?.t;
    return from !== undefined && this.time < from;
  }

  private beatAt(beat: string): number | null {
    return this.script!.cues.find((cue) => cue.kind === "booth" && cue.beat === beat)?.t ?? null;
  }

  /** Goes on with the introductions from here, with another cast, pace or place to watch from. */
  private recast(state: State): void {
    if (!this.introducing) return;
    const { time } = this;
    const script = this.pregameOf({ ...this.script!.event, before: state, after: state });
    if (!script) return;
    if (time >= script.boards!.at(-1)!.t) {
      this.skipCurrent();
      return;
    }
    this.script = script;
    const next = script.cues.findIndex(({ t }) => t > time);
    this.nextCue = next < 0 ? script.cues.length : next;
    attempt("revising the introductions", () => this.listener.onRevised?.(script, time));
  }

  private reviseIntroductions(state: State): void {
    if (!this.introducing) return;
    const { script, time } = this;
    const event: PlayEvent = { ...script!.event, before: state, after: state };
    const revised = { ...script!, event };
    attempt("revising the introductions", () => this.listener.onRevised?.(revised, time));
  }

  /** Makes an outcome public without showing how it happened. */
  private settleOne(event: PlayEvent): void {
    this.stage = null;
    // A replay shows the last play, and that is now one nobody has seen.
    if (event.kind === "pitch" || event.kind === "steal") this.lastPlay = null;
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
    const { script: last, time, pacing, fromStands, plans, saved } = this;
    const script = attempt("building a play", () => {
      const joining = !last || (last.event.kind === "session" && !last.boards);
      const act = last && actAt(last, time);
      return buildPlayScript(event, {
        stage: joining || !act ? this.stage : stageAfter(act.script, act.time),
        pacing,
        fromStands,
        plans,
        saved,
      });
    });
    if (!script) {
      // Whoever comes next takes their places afresh, not where this play would have left them.
      const { seq, after, inning, battingTeam } = event;
      this.standBy({ kind: "session", seq, before: after, after, inning, battingTeam });
      this.settleOne(event);
      return;
    }
    this.script = script;
    this.time = 0;
    this.nextCue = 0;
    this.shownReveal = false;
    this.goesOn = false;
    const cut = attempt("planning a cut", () => this.listener.cutAway?.(script)) ?? null;
    this.shownAgain = cut !== null;
    this.cutAt = cut ?? Infinity;
    attempt("preparing a play", () => this.listener.onScript?.(script));
  }

  /** Moves presentation time on by `dt` real seconds. */
  advance(dt: number): void {
    if (dt <= 0) return;
    this.sinceIntro += dt;
    if (this.replayState) {
      if (!this.replayPaused) {
        this.advanceReplay(dt);
        this.advanceUnseen(dt);
      }
      this.publish();
      return;
    }
    if (this.paused) return;
    if (this.coming) {
      this.advanceUnseen(dt);
      this.bringReplay(dt);
      return;
    }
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
      if (this.leave(this.script)) break;
      if (wasPlaying && !this.playing && this.finish(this.script)) break;
      // Players keep idling on the last script while the simulator or a manager thinks.
      if (this.playing || this.queue.length === 0) break;
      this.startNext();
    }
    this.publish();
  }

  /** Cuts away from a play that is still going on. Returns whether a replay comes next. */
  private leave(script: PlayScript): boolean {
    if (this.time < this.cutAt || !this.shownReveal) return false;
    this.cutAt = Infinity;
    const clips = attempt("choosing a replay", () => this.listener.onCutAway?.(script));
    if (!clips?.length) return false;
    // Once is enough: nothing more is shown of it when it ends.
    this.over = script;
    this.goesOn = true;
    this.coming = { clips, left: REPLAY_COMES_IN };
    return true;
  }

  /**
   * What was on the air goes on behind the replay, almost up to its end. The end itself waits for
   * the viewer to be back: only then does the game go on, and may ask the manager something that
   * would have cut the replay short.
   */
  private advanceUnseen(dt: number): void {
    const { script } = this;
    if (!this.goesOn || !script || script !== this.over || !this.playing) return;
    const most = Math.max(this.time, script.duration - LAST_MOMENT);
    this.time = Math.min(most, this.time + Math.min(dt, 0.25) * RATE[this.pacing]);
    this.emitCues();
  }

  /** Tells the listener a play is over, once. Returns whether a replay of it comes next. */
  private finish(script: PlayScript): boolean {
    if (this.over === script) return false;
    this.over = script;
    const clips = attempt("choosing a replay", () => this.listener.onOver?.(script));
    if (!clips?.length) return false;
    this.coming = { clips, left: REPLAY_COMES_IN };
    return true;
  }

  private bringReplay(dt: number): void {
    const { clips, left } = this.coming!;
    if (left > dt) {
      this.coming = { clips, left: left - dt };
      return;
    }
    this.coming = null;
    this.playClips(clips, "auto");
  }

  /**
   * Back to live at once if the broadcast itself chose this replay. Others stay. Returns whether
   * there was one.
   */
  dropAutoReplay(): boolean {
    const showing = this.replayState !== null && this.clipKind === "auto";
    if (!this.coming && !showing) return false;
    this.clearClips();
    this.publish();
    return true;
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
    this.cutAt = Infinity;
    this.reveal(script);
  }

  /** Ends the current play at once; its outcome becomes public. A replay of its own goes first. */
  skip(): void {
    if (this.dropAutoReplay()) return;
    if (this.sinceIntro < ONE_PRESS) return;
    if (this.introducing) this.sinceIntro = 0;
    this.coming = null;
    if (this.replayState) this.endReplay();
    if (this.playing) this.skipCurrent();
    this.publish();
  }

  setPaused(paused: boolean): void {
    if (paused !== this.paused) this.replayPaused = paused;
    // Pausing is for looking at the game, not at a replay or at half of its wipe.
    if (paused) this.dropAutoReplay();
    this.paused = paused;
    this.revealManagerMoves();
    this.publish();
  }

  /** Counts from the next play on: the one being shown is already cast. The introductions last. */
  setFromStands(fromStands: boolean): void {
    if (fromStands === this.fromStands) return;
    this.fromStands = fromStands;
    this.recastAsIs();
  }

  private recastAsIs(): void {
    if (!this.introducing) return;
    this.recast(this.script!.event.before);
    this.publish();
  }

  /** From the next play on, the bullpens get ready the way these managers would have them. */
  setPlans(plans: PitchingPlans): void {
    this.plans = plans;
  }

  /** Looks saved with the players, which the next script uses. */
  setSavedLooks(saved: SavedPlayerLooks): void {
    this.saved = saved;
  }

  setPacing(pacing: Pacing): void {
    if (pacing === this.pacing) return;
    this.pacing = pacing;
    if (pacing === "fast") {
      this.dropAutoReplay();
      if (this.introducing) this.skipCurrent();
    }
    if (pacing === "brisk" || pacing === "realistic") this.recastAsIs();
    if (pacing === "instant") {
      this.coming = null;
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
    if (kind !== "auto") {
      attempt("stopping the sound", () => this.listener.onFlush?.());
      // Asked for by the viewer, so the live picture waits where it is.
      this.goesOn = false;
    }
    this.coming = null;
    this.replayPaused = false;
    this.clips = clips;
    this.clipKind = kind;
    this.showClip(0);
    this.publish();
  }

  private showClip(index: number): void {
    const clip = this.clips[index];
    this.clipIndex = index;
    this.replayState = { ...clip, time: clip.from, held: 0 };
    this.emitTalk(clip, -Infinity, clip.from);
  }

  /** Jumps to another clip. Past the last one, back to live. */
  skipClip(step: 1 | -1): void {
    if (!this.replayState) return;
    const index = Math.max(0, this.clipIndex + step);
    if (index >= this.clips.length) {
      this.endReplay();
      return;
    }
    if (this.clipKind !== "auto") attempt("stopping the sound", () => this.listener.onFlush?.());
    this.showClip(index);
    this.publish();
  }

  private advanceReplay(dt: number): void {
    const replay = this.replayState!;
    const time = replay.time + Math.min(dt, 0.25) * replay.rate;
    if (this.clipKind === "highlights") this.emitClipCues(replay, time);
    this.emitTalk(replay, replay.time, Math.min(time, replay.to));
    if (time < replay.to) this.replayState = { ...replay, time };
    else if (replay.held < (replay.hold ?? 0))
      this.replayState = { ...replay, time: replay.to, held: replay.held + dt };
    else if (this.clipIndex + 1 < this.clips.length) this.showClip(this.clipIndex + 1);
    else this.endReplay();
  }

  /** The announcers speak up at moments of the clip after `last`, up to `now`. */
  private emitTalk({ talk = [], script }: Clip, last: number, now: number): void {
    for (const { t, beat } of talk)
      if (t > last && t <= now)
        attempt(`talking over a ${beat}`, () => this.listener.onTalk?.(beat, script));
  }

  private emitClipCues({ script, time: last }: Replay, now: number): void {
    for (const cue of script.cues)
      if (cue.t > last && cue.t <= now && HIGHLIGHT_SOUNDS.has(cue.kind))
        attempt(`a ${cue.kind} cue`, () => this.listener.onCue?.(cue, script, now - cue.t));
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
    this.coming = null;
    this.replayState = null;
    this.clips = [];
    this.clipIndex = 0;
  }

  endReplay(): void {
    if (!this.replayState) return;
    // Bat, ball and crowd of a highlight must not ring on over the live picture.
    if (this.clipKind === "highlights")
      attempt("stopping the sound", () => this.listener.onFlush?.());
    this.clearClips();
    this.publish();
  }
}
