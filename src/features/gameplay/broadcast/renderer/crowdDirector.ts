import { crowdReaction } from "@feat/gameplay/broadcast/audio/reaction";
import {
  broadcastElapsedAtProgress,
  type BroadcastFrame,
  type BroadcastPlay,
  type BroadcastSnapshot,
} from "@feat/gameplay/broadcast/model";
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
  frame?: BroadcastFrame;
  snapshot?: BroadcastSnapshot;
  music?: CrowdFrame["music"];
}

const DURATION = 2700;
const intensity = { cheer: 1, applause: 0.75, groan: -1, gasp: -0.55 };

function amplitude(play: BroadcastPlay) {
  const reaction = crowdReaction(play);
  const level =
    reaction && reaction in intensity ? intensity[reaction as keyof typeof intensity] : 0;
  if (
    play.walkOff ||
    play.kind === "home-run" ||
    play.after.gameOver ||
    play.kind === "double-play" ||
    play.kind === "caught-stealing" ||
    (play.kind === "flyout" && (play.contact === "line" || play.contact === "deep"))
  )
    return Math.sign(level);
  if (play.before.inning >= 8 && Math.abs(play.before.score[0] - play.before.score[1]) <= 1)
    return Math.sign(level) * Math.min(1, Math.abs(level) + 0.18);
  return level;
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

  sample(params: Sample): CrowdFrame {
    const result = this.envelope(params);
    const { frame, snapshot } = params;
    if (!frame || !snapshot) return result;
    const teamColor = (team: 0 | 1) =>
      snapshot.players.find((player) => player.team === team && player.role !== "umpire")?.color ??
      "";
    result.colors = [teamColor(0), teamColor(1)];
    if (result.reducedMotion) return result;
    if (!params.replay && frame.transition?.kind === "changeover") result.music = params.music;
    if (frame.phase !== "reset") {
      result.ball = frame.ball;
      // A shared neutral swell follows visible height and distance only.
      const [x, y, z] = frame.ball;
      if (z > 20 && (frame.phase === "contact" || frame.phase === "field")) {
        result.anticipation = Math.max(
          result.anticipation,
          Math.min(0.98, Math.hypot(x, z) / 85, y / 14),
        );
      }
    }
    const cue = frame.transition;
    if (cue?.phase === "stretch")
      result.stretch = Math.min(1, cue.progress * 5, (1 - cue.progress) * 6);
    if (cue?.phase === "celebration" && params.play && params.progress === 1) {
      const level = amplitude(params.play);
      const energy = Math.min(1, cue.progress * 6, (1 - cue.progress) * 4);
      if (Math.abs(result.reaction) < Math.abs(level) * energy) result.reaction = level * energy;
    }
    return result;
  }

  private envelope({
    play,
    progress,
    delta,
    liveFrame,
    paused,
    replay,
    reducedMotion,
  }: Sample): CrowdFrame {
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
