import {
  broadcastElapsedAtProgress,
  type BroadcastPlay,
  broadcastPlayDuration,
  broadcastProgressAtElapsed,
  type BroadcastSnapshot,
} from "@feat/gameplay/broadcast/model";

export interface BroadcastSceneState {
  snapshot: BroadcastSnapshot;
  play: BroadcastPlay | null;
  speed: number;
  paused: boolean;
}

/** No queue; this disposable presentation clock only observes simulation events. */
export class PlaybackClock {
  current: BroadcastSceneState | undefined;
  progress = 1;
  private eventKey?: string;
  private completedEventKey?: string;
  private presentedEventKey?: string;
  private frozen = false;

  /** A manual play started while paused can finish; an existing paused play freezes. */
  get animating(): boolean {
    return this.progress < 1 && !this.frozen;
  }

  update(state: BroadcastSceneState) {
    const previous = this.current;
    this.current = state;
    const { play, speed, paused } = state;
    if (!play) {
      this.finish();
      return;
    }

    if (this.eventKey !== play.eventKey) {
      this.eventKey = play.eventKey;
      this.progress = broadcastPlayDuration(speed, play) > 0 ? 0 : 1;
      this.frozen = false;
    } else if (broadcastPlayDuration(speed, play) === 0) {
      this.finish();
    } else if (paused && !previous?.paused && this.progress < 1) {
      this.frozen = true;
    } else if (!paused) {
      this.frozen = false;
    }
  }

  tick(delta: number, reducedMotion = false) {
    const { speed, play } = this.current ?? { speed: 0, play: null };
    if (reducedMotion || !play || broadcastPlayDuration(speed, play) === 0) {
      this.finish();
    } else if (this.animating) {
      // Keep normalized animation position across speed changes, then use the
      // new timeline for the remaining time. Never restart or rewind the play.
      const elapsed = broadcastElapsedAtProgress(speed, play, this.progress) + Math.max(0, delta);
      this.progress = broadcastProgressAtElapsed(speed, play, elapsed);
    }
  }

  finish() {
    this.progress = 1;
    this.frozen = false;
  }

  /** Acknowledge the result only after its actual presentation frame. */
  takeOutcome(revealAt: number): string | undefined {
    const eventKey = this.current?.play?.eventKey;
    if (this.progress < revealAt || !eventKey || eventKey === this.presentedEventKey) return;
    this.presentedEventKey = eventKey;
    return eventKey;
  }

  /** Only the latest event can complete; call after its settled frame is rendered. */
  takeCompletion(): string | undefined {
    const eventKey = this.current?.play?.eventKey;
    if (this.progress < 1 || !eventKey || eventKey === this.completedEventKey) return;
    this.completedEventKey = eventKey;
    return eventKey;
  }
}
