import { crowdReaction } from "@feat/gameplay/broadcast/audio/reaction";
import { broadcastElapsedAtProgress, type BroadcastPlay } from "@feat/gameplay/broadcast/model";
import { BROADCAST_REALISTIC_PACE_MS as SPEED } from "@feat/gameplay/broadcast/pacingConstants";
import type { CrowdFrame } from "@feat/gameplay/broadcast/stadium/crowdMotion";

import { reactionProgress } from "./replay";

interface Sample {
  play: BroadcastPlay | null;
  progress: number;
  delta: number;
  liveFrame: boolean;
  paused: boolean;
  replay: boolean;
  reducedMotion: boolean;
}

const DURATION = 2700;
const intensity = { cheer: 1, applause: 0.75, groan: -1, gasp: -0.55 };

function amplitude(play: BroadcastPlay) {
  const reaction = crowdReaction(play);
  return reaction && reaction in intensity ? intensity[reaction as keyof typeof intensity] : 0;
}

function response(level: number, age: number) {
  return level * Math.max(0, Math.min(1, age / 400, (DURATION - age) / 1400));
}

/** One audience response on the same frame as the audible crowd cue. Live
 * cheers can decay into the break after a score. A replay uses only clip time. */
export class CrowdDirector {
  private time = 0;
  private eventKey?: string;
  private started?: number;
  private level = 0;
  animating = false;

  reset() {
    this.eventKey = undefined;
    this.started = undefined;
    this.level = 0;
    this.animating = false;
  }

  sample({ play, progress, delta, liveFrame, paused, replay, reducedMotion }: Sample): CrowdFrame {
    const still = { time: this.time, reaction: 0, anticipation: 0, reducedMotion };
    if (reducedMotion) {
      this.reset();
      return still;
    }
    // Only the count and delivery phase influence the pre-result gesture.
    const focused = play?.before.strikes === 2 && play.before.balls === 3;
    const anticipation = play
      ? (focused ? 1 : 0.55) * Math.max(0, Math.min(1, progress * 4, (0.9 - progress) * 3))
      : 0;

    if (play && replay) {
      this.animating = false;
      const time = broadcastElapsedAtProgress(SPEED, play, progress);
      const at = reactionProgress(play);
      // Walk-offs and scoring plays reveal on the very last frame. Leave
      // their reaction visible on that freeze frame, including after a seek.
      const age = at === 1 ? 400 : time - broadcastElapsedAtProgress(SPEED, play, at);
      const reaction = progress >= at ? response(amplitude(play), age) : 0;
      return { time, anticipation, reaction, reducedMotion };
    }

    if (play?.eventKey !== this.eventKey) {
      this.reset();
      this.eventKey = play?.eventKey;
    }
    if (!paused || liveFrame) this.time += delta;
    if (play && liveFrame && this.started === undefined && progress >= reactionProgress(play)) {
      this.level = amplitude(play);
      // A manual final frame stays paused until the next pitch.
      this.started = this.time - (paused && progress === 1 ? 400 : 0);
    }
    const age = this.started === undefined ? DURATION : this.time - this.started;
    this.animating = !paused && this.level !== 0 && age < DURATION;
    return { time: this.time, anticipation, reaction: response(this.level, age), reducedMotion };
  }
}
