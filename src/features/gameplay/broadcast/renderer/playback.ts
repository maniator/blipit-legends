import {
  broadcastElapsedAtProgress,
  type BroadcastPlay,
  broadcastPlayDuration,
  broadcastProgressAtElapsed,
  type BroadcastSnapshot,
  type FieldTransition,
  fieldTransitionDuration,
} from "@feat/gameplay/broadcast/model";
import { introductionKey } from "@feat/gameplay/broadcast/model/pacing";
import { hasLiveResult } from "@feat/gameplay/broadcast/model/play";

import { reactionProgress } from "./replay";

export interface BroadcastSceneState {
  snapshot: BroadcastSnapshot;
  play: BroadcastPlay | null;
  transition?: FieldTransition | null;
  speed: number;
  paused: boolean;
}

/** No queue; this disposable presentation clock only observes simulation events. */
export class PlaybackClock {
  current: BroadcastSceneState | undefined;
  progress = 1;
  transitionProgress = 1;
  private eventKey?: string;
  private completedEventKey?: string;
  private presentedEventKey?: string;
  private calledResult?: string;
  private frozen = false;

  /** A manual play started while paused can finish; an existing paused play freezes. */
  get animating(): boolean {
    return (this.progress < 1 || this.transitionProgress < 1) && !this.frozen;
  }

  get transition() {
    if (this.progress === 1 && this.transitionProgress < 1) return this.current?.transition;
  }

  update(state: BroadcastSceneState) {
    const previous = this.current;
    this.current = state;
    const { play, speed, paused, transition } = state;
    const key =
      play?.eventKey ??
      (transition?.kind === "pregame" ? introductionKey(state.snapshot) : undefined);
    if (!key) {
      this.eventKey = undefined;
      this.finish();
      return;
    }

    const cut = fieldTransitionDuration(speed, transition ?? null);
    if (this.eventKey !== key) {
      this.eventKey = key;
      this.progress = play && broadcastPlayDuration(speed, play) > 0 ? 0 : 1;
      this.transitionProgress = cut ? 0 : 1;
      this.frozen = false;
    } else {
      if (!cut) this.transitionProgress = 1;
      if (play && broadcastPlayDuration(speed, play) === 0) this.finish();
      if (paused && !previous?.paused && this.animating) this.frozen = true;
      else if (!paused) this.frozen = false;
    }
  }

  tick(delta: number, reducedMotion = false) {
    const { speed, play } = this.current ?? { speed: 0, play: null };
    if (reducedMotion) {
      this.finish();
    } else if (this.animating && this.transition) {
      const duration = fieldTransitionDuration(speed, this.transition);
      this.transitionProgress = duration
        ? Math.min(1, this.transitionProgress + Math.max(0, delta) / duration)
        : 1;
    } else if (this.animating && play) {
      // Keep normalized animation position across speed changes, then use the
      // new timeline for the remaining time. Never restart or rewind the play.
      const elapsed = broadcastElapsedAtProgress(speed, play, this.progress) + Math.max(0, delta);
      this.progress = broadcastProgressAtElapsed(speed, play, elapsed);
    }
  }

  finish() {
    this.progress = 1;
    this.transitionProgress = 1;
    this.frozen = false;
  }

  // The catch or tag ends the play. The end of the changeover starts
  // the next half. A postgame sequence can show FINAL after recovery.
  private get holdingThirdOut() {
    const play = this.current?.play;
    return this.transition?.kind === "changeover" && !!play && hasLiveResult(play);
  }

  canShowOutcome(revealAt: number) {
    return this.progress >= revealAt && !this.holdingThirdOut;
  }

  /** If playback jumps straight to settlement, use the ordinary outcome
   * callback. Otherwise speak just once after the conclusive draw. */
  takeVisibleResult(): string | undefined {
    const play = this.current?.play;
    if (
      !play ||
      !hasLiveResult(play) ||
      (this.progress >= 1 && !this.holdingThirdOut) ||
      this.progress < reactionProgress(play) ||
      this.calledResult === play.eventKey
    )
      return;
    this.calledResult = play.eventKey;
    return play.eventKey;
  }

  /** Acknowledge the result only after its actual presentation frame. */
  takeOutcome(revealAt: number): string | undefined {
    const eventKey = this.current?.play?.eventKey;
    if (!this.canShowOutcome(revealAt) || !eventKey || eventKey === this.presentedEventKey) return;
    this.presentedEventKey = eventKey;
    return eventKey;
  }

  /** Only the latest event can complete; call after its settled frame is rendered. */
  takeCompletion(): string | undefined {
    const eventKey = this.eventKey;
    if (
      this.progress < 1 ||
      this.transitionProgress < 1 ||
      !eventKey ||
      eventKey === this.completedEventKey
    )
      return;
    this.completedEventKey = eventKey;
    return eventKey;
  }
}
