import {
  broadcastOutcomeProgress,
  type BroadcastPlay,
  broadcastPlayDuration,
  broadcastProgressAtElapsed,
  broadcastRevealProgress,
} from "@feat/gameplay/broadcast/model";
import { liveScore } from "@feat/gameplay/broadcast/model/graphics";
import { hasLiveResult } from "@feat/gameplay/broadcast/model/play";
import { BROADCAST_REALISTIC_PACE_MS as SPEED } from "@feat/gameplay/broadcast/pacingConstants";

function scoring(play: BroadcastPlay) {
  return play.before.score.some((runs, team) => runs !== play.after.score[team]);
}

export function revealProgress(play?: BroadcastPlay | null) {
  return play
    ? broadcastRevealProgress({
        ...play,
        scoreChanged: scoring(play),
        gameOver: play.after.gameOver,
      })
    : 1;
}

/** Conclusive glove contact or wall clearance can precede the next lineup. */
export function reactionProgress(play: BroadcastPlay) {
  if (hasLiveResult(play)) return broadcastOutcomeProgress(play);
  const reveal = revealProgress(play);
  if (play.kind === "flyout" && reveal < 1) {
    // The closed mitt settles an ordinary flyout. Let a tagging runner
    // break for the next base before reacting to that play.
    const tag = play.after.players.some(
      (runner) =>
        runner.role === "runner" &&
        !play.before.players.some((p) => p.role === "runner" && p.base === runner.base),
    );
    if (!tag) return reveal;
  }
  const at = play.kind === "strikeout" ? 0.8 : play.kind === "double-play" ? 0.985 : 0.9;
  return Math.max(at, reveal);
}

/** Score during a play whose next lineup or FINAL is still withheld. */
export function heldScore(play: BroadcastPlay, progress: number) {
  return hasLiveResult(play) && progress >= reactionProgress(play) ? liveScore(play) : play.before;
}

/** Fast playback or a long refresh can step straight from in front of
 * the wall into the seats. Draw the crossing for that frame, without
 * rewinding the clock or changing the position of a paused seek. */
export function drawProgress(play: BroadcastPlay | null, previous: number, next: number) {
  if (play?.kind === "home-run" && next < 1) {
    const wall = broadcastOutcomeProgress(play);
    if (previous < wall && next >= wall) return wall;
  }
  return next;
}

interface ReplayState {
  last: BroadcastPlay | null;
  highlight: BroadcastPlay | null;
  clip: BroadcastPlay | null;
  playing: boolean;
  rate: 0.5 | 1;
  fraction: number;
}

const empty: ReplayState = {
  last: null,
  highlight: null,
  clip: null,
  playing: false,
  rate: 1,
  fraction: 0,
};

/**
 * Two compact, immutable event projections at most. The renderer samples this
 * clock separately. Seeking cannot complete a live pitch or dispatch game actions.
 */
export class Replay {
  private state = empty;
  private elapsed = 0;
  private duration = 0;
  private readonly listeners = new Set<() => void>();
  progress = 0;

  getState = () => this.state;
  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };
  display = () => {
    const { clip } = this.state;
    if (!clip) return null;
    return this.progress < revealProgress(clip) ? heldScore(clip, this.progress) : clip.after;
  };
  get animating() {
    return this.state.playing;
  }

  remember(play: BroadcastPlay) {
    this.stop();
    if (["shift", "substitution", "other"].includes(play.kind) || play.intentionalWalk) return;
    const notable =
      play.walkOff ||
      scoring(play) ||
      ["double-play", "triple", "home-run", "caught-stealing"].includes(play.kind);
    this.publish({ last: play, highlight: notable ? play : this.state.highlight });
  }

  start(clip: BroadcastPlay, reducedMotion = false) {
    if (clip !== this.state.last && clip !== this.state.highlight) return;
    this.duration = broadcastPlayDuration(SPEED, clip);
    this.elapsed = this.progress = 0;
    this.publish({ clip, playing: !reducedMotion, fraction: 0 });
  }

  toggle() {
    if (!this.state.clip) return;
    if (this.progress === 1) this.start(this.state.clip);
    else this.publish({ playing: !this.animating });
  }

  setRate(rate: ReplayState["rate"]) {
    this.publish({ rate });
  }

  seek(fraction: number) {
    if (!this.state.clip || !Number.isFinite(fraction)) return;
    this.move(Math.max(0, Math.min(1, fraction)) * this.duration, true);
  }

  tick(delta: number) {
    if (!this.animating) return;
    this.move(Math.min(this.duration, this.elapsed + Math.max(0, delta) * this.state.rate), false);
  }

  stop() {
    if (this.state.clip) this.publish({ clip: null, playing: false, fraction: 0 });
  }

  reset() {
    if (this.state.last) this.publish(empty);
  }

  private move(elapsed: number, seek: boolean) {
    const prior = this.display();
    this.elapsed = elapsed;
    this.progress = broadcastProgressAtElapsed(SPEED, this.state.clip ?? undefined, elapsed);
    const playing = !seek && elapsed < this.duration;
    // Redraw the transport at 10 Hz, always publishing the exact score boundary.
    if (
      !playing ||
      prior !== this.display() ||
      elapsed - this.state.fraction * this.duration >= 100
    ) {
      this.publish({ playing, fraction: elapsed / this.duration });
    }
  }

  private publish(patch: Partial<ReplayState>) {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) listener();
  }
}
