import { broadcastHidden } from "@feat/gameplay/broadcast/pip/visibility";
import { appLog } from "@shared/utils/logger";

import { BROADCAST_REALISTIC_PACE_MS, BROADCAST_SLOW_PACE_MS } from "../pacingConstants";
import type { BroadcastPlay, BroadcastSnapshot } from "./types";

export function introductionKey(snapshot: Pick<BroadcastSnapshot, "gameId" | "teams">) {
  return `pregame/${snapshot.gameId ?? snapshot.teams.join("/")}`;
}

export const PACING_POLL_MS = 100;
const LOAD_TIMEOUT_MS = 35_000;
const MAX_PLAY_WAIT_MS = 35_000;

interface PlaybackLease {
  key: string;
  started: number;
  deadline: number;
  rest: number;
  settled: boolean;
  skipped: boolean;
  inBreak?: boolean;
  stadiumMusic?: boolean;
  expire: () => void;
}

/** The one scheduler-facing interface: no state writes, RNG, or game actions. */
export interface BroadcastPacing {
  remaining(): number;
  requested(): void;
  hasStadiumMusic?(): boolean;
  classicMusicRemaining?(): number;
  waitForOutcome?(key: string, callback: (skipped: boolean) => void): () => void;
}

/** Natural space after a settled presentation, before the next simulated pitch. */
export function broadcastRest(play: BroadcastPlay, speed: number): number {
  if (play.after.gameOver) return 0;
  const atBatCompleted =
    play.before.players.find((player) => player.role === "batter")?.id !==
    play.after.players.find((player) => player.role === "batter")?.id;
  const base = play.halfChanged ? 2400 : atBatCompleted ? 1250 : 650;
  return (
    base +
    (speed >= BROADCAST_SLOW_PACE_MS ? BROADCAST_SLOW_PACE_MS - BROADCAST_REALISTIC_PACE_MS : 0)
  );
}

/** One disposable presentation lease at a time. A stale completion cannot
 * release a different play, including a manager action at the same pitchKey. */
export class BroadcastPacer implements BroadcastPacing {
  private ready = false;
  private stadiumMixer = false;
  private classicUntil = 0;
  private presenting = false;
  private readonly stepListeners = new Set<() => void>();
  private loadingSince: number;
  private lease?: PlaybackLease;
  private awaitingUntil = 0;
  private introduced?: string;
  private pausedAt?: number;
  private lastOutcome?: { key: string; skipped: boolean };
  private listeners = new Set<(skipped: boolean) => void>();

  constructor(
    private now = () => performance.now(),
    private hidden = broadcastHidden,
  ) {
    this.loadingSince = this.now();
  }

  setReady(ready: boolean) {
    this.ready = ready;
    this.setPresenting(false);
    this.clear();
    this.loadingSince = this.now();
    this.awaitingUntil = ready ? this.now() + 500 : 0;
    if (!ready) this.pausedAt = undefined;
  }

  /** Owned by the game, so a camera remount or view change cannot reintroduce it. */
  introduce(key: string) {
    if (this.introduced === key) return false;
    this.introduced = key;
    return true;
  }

  /** The final out can follow a long play. Give the subsequent on-field
   * sequence its own bounded presentation budget, once per committed play. */
  beginBreak(key: string) {
    const lease = this.lease;
    if (!lease || lease.key !== key || lease.inBreak || lease.settled || lease.skipped) return;
    lease.inBreak = true;
    lease.started = this.now();
    lease.deadline = lease.started + MAX_PLAY_WAIT_MS;
  }

  // Manual stepping also needs a settled frame at Fast, where the autoplay
  // scheduler deliberately runs independently of a presentation lease.
  canAdvance = () => this.ready && !this.presenting;

  subscribeStep = (listener: () => void) => {
    this.stepListeners.add(listener);
    return () => this.stepListeners.delete(listener);
  };

  setPresenting(presenting: boolean) {
    this.presenting = presenting;
    for (const listener of this.stepListeners) listener();
  }

  setPaused(paused: boolean) {
    const now = this.now();
    if (paused) this.pausedAt ??= now;
    else if (this.pausedAt !== undefined) {
      if (this.lease) this.lease.deadline += now - Math.max(this.pausedAt, this.lease.started);
      this.pausedAt = undefined;
    }
  }

  hasStadiumMusic() {
    return this.stadiumMixer || !!this.lease?.stadiumMusic;
  }

  /** A field mixer, including a muted one, owns both the stretch and finale. */
  setStadiumMixer(present: boolean) {
    this.stadiumMixer = present;
    this.classicUntil = 0;
  }

  /** Only a successfully started Classic phrase may use the space between
   * pitches. The stretch is the longest at 9.65 seconds. No renderer lease. */
  holdClassicMusic(ms: number) {
    this.classicUntil = Number.isFinite(ms) && ms > 0 ? this.now() + Math.min(ms, 10_000) : 0;
  }

  classicMusicRemaining = () =>
    this.classicUntil && !this.hidden()
      ? Math.max(0, Math.min(PACING_POLL_MS, this.classicUntil - this.now()))
      : 0;

  begin(key: string, rest: number, expire: () => void, stadiumMusic = false) {
    if (this.lease?.key === key) return;
    this.clear();
    const started = this.now();
    this.lease = {
      key,
      started,
      deadline: started + MAX_PLAY_WAIT_MS,
      rest,
      settled: false,
      skipped: false,
      stadiumMusic,
      expire,
    };
    this.awaitingUntil = 0;
  }

  complete(key: string) {
    const lease = this.lease;
    if (lease?.key !== key || lease.settled) return;
    lease.settled = true;
    lease.started = this.now();
    lease.deadline = lease.started + lease.rest;
    this.reveal(key);
  }

  skip(key: string) {
    if (this.lease?.key !== key) return;
    this.lease.skipped = true;
    this.lease.rest = 0;
    if (this.lease.settled) this.lease.deadline = this.now();
  }

  /** A result may be spoken only once its actual presentation frame has been shown.
   * No historical queue: all subscribers belong to the one current lease. */
  waitForOutcome(key: string, callback: (skipped: boolean) => void): () => void {
    if (this.lastOutcome?.key === key) {
      callback(this.lastOutcome.skipped);
      return () => {};
    }
    if (this.lease?.key !== key) {
      callback(true);
      return () => {};
    }
    this.listeners.add(callback);
    return () => {
      this.listeners.delete(callback);
    };
  }

  reveal(key: string, skipped = false) {
    if (this.lease?.key !== key || this.lastOutcome?.key === key) return;
    const skipResult = skipped || this.lease.skipped;
    this.lastOutcome = { key, skipped: skipResult };
    const listeners = [...this.listeners];
    this.listeners.clear();
    for (const listener of listeners) {
      try {
        listener(skipResult);
      } catch (error) {
        appLog.warn("Broadcast outcome cue failed", error);
      }
    }
  }

  clear() {
    this.listeners.clear();
    this.lastOutcome = undefined;
    this.lease = undefined;
    this.awaitingUntil = 0;
  }

  requested() {
    // The command provider publishes asynchronously. Do not issue a subsequent
    // pitch in the short interval before its presentation lease is installed.
    this.awaitingUntil = this.now() + 250;
  }

  remaining(): number {
    const now = this.now();
    // Realistic mode does not silently sprint through unattended games while
    // visual playback is suspended in a background tab.
    if (this.hidden() || this.pausedAt !== undefined) return PACING_POLL_MS;
    if (!this.ready && now - this.loadingSince < LOAD_TIMEOUT_MS) return PACING_POLL_MS;
    if (this.lease && now >= this.lease.deadline) {
      const expired = this.lease;
      if (!expired.settled) this.reveal(expired.key, true);
      if (this.lease !== expired) return PACING_POLL_MS;
      this.lease = undefined;
      if (!expired.settled) {
        this.awaitingUntil = now + 250;
        expired.expire();
      }
    }
    const next = Math.max(this.awaitingUntil, this.lease?.deadline ?? 0);
    return Math.max(0, Math.min(PACING_POLL_MS, next - now));
  }
}
