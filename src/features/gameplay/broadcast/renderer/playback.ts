import {
  type BroadcastPlay,
  broadcastPlayDuration,
  type BroadcastSnapshot,
} from "@feat/gameplay/broadcast/model";

export interface BroadcastSceneState {
  snapshot: BroadcastSnapshot;
  play: BroadcastPlay | null;
  speed: number;
  paused: boolean;
}

/** No queue; the clock is disposable, never blocks or calls the simulation. */
export class PlaybackClock {
  current: BroadcastSceneState | undefined;
  progress = 1;

  update(state: BroadcastSceneState) {
    const previous = this.current;
    this.current = state;
    if (!state.play || broadcastPlayDuration(state.speed) === 0) {
      this.finish();
    } else if (previous?.play?.eventKey !== state.play.eventKey) {
      this.progress = 0;
    } else if (state.paused && !previous?.paused) {
      // Pause settles the displayed play. A new pitch while paused can still be presented.
      this.finish();
    }
  }

  tick(delta: number, reducedMotion = false) {
    const duration = broadcastPlayDuration(this.current?.speed ?? 0);
    if (reducedMotion || duration === 0) this.finish();
    else this.progress = Math.min(1, this.progress + Math.max(0, delta) / duration);
  }

  finish() {
    this.progress = 1;
  }
}
