import type { BroadcastCue } from "@feat/gameplay/broadcast/audio";
import { crowdReaction, prePitchCue, umpireCue } from "@feat/gameplay/broadcast/audio/reaction";
import { availableClip } from "@feat/gameplay/broadcast/commentary/voiceBank";
import {
  type AnimatedPlayer,
  broadcastElapsedAtProgress,
  type BroadcastFrame,
  type BroadcastPlay,
  hitsBackstop,
  isBatted,
  PITCH_CONTACT,
  RETURN_CATCH,
  returnsToPitcher,
} from "@feat/gameplay/broadcast/model";
import { ATTEMPT, FLIGHT_END } from "@feat/gameplay/broadcast/model/actionClock";
import { assignments } from "@feat/gameplay/broadcast/model/coverage";
import { hasLiveResult } from "@feat/gameplay/broadcast/model/play";

import { reactionProgress, revealProgress } from "./replay";

/** Only use the visible sprint down the third-base line. A score
 * projection cannot tell us whether the runner has started yet. */
export function headingHome({ role, motion, position: [x, , z], heading }: AnimatedPlayer) {
  return (
    role === "runner" &&
    motion === "run" &&
    x > 0 &&
    Math.abs(x - z) < 1.4 &&
    Math.sin(heading) < -0.4 &&
    Math.cos(heading) < -0.4
  );
}

interface CueSample {
  play: BroadcastPlay | null;
  speed?: number;
  progress: number;
  silent: boolean;
  frame?: BroadcastFrame;
}

/** Match the same offensive stride for both timing and stereo position.
 * A defender taking his first step off the bat isn't a baserunner. */
export function audibleRunner(frame: BroadcastFrame) {
  return (
    frame.players.find((p) => p.motion === "run" && p.role === "runner" && p.attempt) ??
    frame.players.find((p) => p.motion === "run" && (p.role === "runner" || p.role === "batter"))
  );
}

/** Only describe what a viewer has seen. The same path produces the same
 * call on a catch, a hit or a drive leaving the yard. */
export function flightObservation(frame: BroadcastFrame, progress: number) {
  if (progress <= PITCH_CONTACT || progress >= 0.64 || frame.phase === "reset") return;
  const [x, height, depth] = frame.ball;
  const radius = Math.hypot(x, depth);
  if (depth < 22 || Math.abs(x) >= depth) return;
  // An especially high arc can be visible well before a shorter fly
  // reaches 38 m. That extra carry gives a longer voice time to finish.
  if ((radius >= 38 && height > 13) || (radius >= 34 && height > 22)) {
    // Looking out from home, positive X is toward the third-base line.
    // Leave the alleys general while the ball is still curving.
    if (Math.abs(x) < depth * 0.155) return "deepCenter";
    if (Math.abs(x) > depth * 0.45) return x > 0 ? "deepLeft" : "deepRight";
    return "deepFlight";
  }
  if (radius >= 43 && height > 2 && Math.abs(x) / depth > 0.24 && Math.abs(x) / depth < 0.68)
    return "inTheGap";
}

/** A flight call must fit before the result takes over the booth. The
 * animation clock is nonlinear, particularly for catches and home runs. */
export function timedFlightCall(
  frame: BroadcastFrame,
  progress: number,
  play: BroadcastPlay,
  speed: number,
  deepPauseMs?: number,
) {
  const call = flightObservation(frame, progress);
  if (!call) return;
  // Finish by landing or catch even if a runner or inning change holds
  // the scorebug longer. Don't use that extra time to hint at a score.
  const remaining =
    broadcastElapsedAtProgress(speed, play, 0.67) -
    broadcastElapsedAtProgress(speed, play, progress);
  // A sustained drive can wait for the next frame. Recheck the live
  // trajectory each time instead of scheduling speech from a prediction.
  // The lower bound also drops calls after a skipped window.
  if (
    deepPauseMs !== undefined &&
    call !== "inTheGap" &&
    availableClip(call, (remaining - deepPauseMs) / 1000)
  )
    return;
  if (availableClip(call, (remaining - 180) / 1000)) return call;
}

/** Presentation-local cue timing, never called by the gameplay engine.
 * A late frame emits the latest crossed cue, not a backlog of missed sounds. */
export class CueDirector {
  private eventKey?: string;
  private previous = 0;
  private ran = false;
  private impactAt?: number;
  private slid = false;
  private swelled = false;
  private catches: number[] = [];

  update({
    play,
    progress,
    silent,
    frame,
    speed,
  }: CueSample):
    | BroadcastCue
    | { impact: BroadcastCue; crowd?: BroadcastCue; ruling?: BroadcastCue }
    | undefined {
    if (!play) return;
    if (this.eventKey !== play.eventKey) {
      this.eventKey = play.eventKey;
      this.previous = 0;
      this.ran = this.slid = this.swelled = false;
      this.impactAt = undefined;
      this.catches = assignments(play)
        .filter((a) => !a.barehand)
        .map(({ catchAt }) => catchAt);
    }
    const before = this.previous;
    this.previous = Math.max(this.previous, progress);
    if (progress <= before || silent || ["other", "shift", "substitution"].includes(play.kind)) {
      if (silent) this.ran = this.slid = this.swelled = true;
      return;
    }

    const crossed = (point: number) => before < point && progress >= point;
    // Reaction after actual fielding or scoring; the crowd doesn't independently
    // decide how the play ended. Intentional walks only react if a run scores.
    const reactionAt = reactionProgress(play);
    const stealing = play.kind === "steal" || play.kind === "caught-stealing";
    // At Fast the throw, call and applause can cross the same screen
    // refresh. Keep each bus once without sending sound on a silent seek.
    // A third-out tag is conclusive before the next half can be shown.
    const verdictAt = play.kind === "caught-stealing" ? reactionAt : revealProgress(play);
    const ruling =
      progress < 1 && crossed(Math.max(0.45, verdictAt + 0.025))
        ? umpireCue(play.kind, play.swung)
        : undefined;
    if (stealing && ruling && before >= ATTEMPT.throw) {
      const crowd = crossed(reactionAt) ? crowdReaction(play) : undefined;
      if (this.catches.some(crossed)) return { impact: "glove", ruling, crowd };
      return crowd ? { impact: ruling, crowd } : ruling;
    }
    if (crossed(reactionAt)) {
      const reaction = crowdReaction(play);
      // At low frame rates impact and closure can land on one draw.
      // Keep both sounds without repeating an impact already heard.
      const impactAt = play.kind === "flyout" && hasLiveResult(play) ? FLIGHT_END : reactionAt;
      if (reaction && progress < 1 && crossed(impactAt) && this.catches.includes(impactAt))
        return { impact: "glove", crowd: reaction };
      if (reaction) return reaction;
    }
    if (progress >= 1) return;
    if (crossed(0.67) && hitsBackstop(play)) return "backstop";
    if ((returnsToPitcher(play) && crossed(RETURN_CATCH)) || this.catches.some(crossed)) {
      return "glove";
    }
    if (!play.intentionalWalk && !stealing && crossed(PITCH_CONTACT)) {
      this.impactAt = progress;
      return isBatted(play) ? "bat" : "glove";
    }
    if (stealing && crossed(ATTEMPT.receive) && progress < ATTEMPT.transfer) return "glove";
    if (ruling) return ruling;
    if (progress < PITCH_CONTACT && !play.intentionalWalk && !stealing && crossed(0.045)) {
      const field = prePitchCue(play.before);
      if (field) return field;
    }
    // Only play footstep or dirt Foley when a corresponding actor's animation
    // is actually sampled. Never imply a slide/catch that was not presented.
    if (!this.slid && frame?.players.some(({ motion }) => motion === "slide")) {
      this.slid = true;
      return "slide";
    }
    // At Fast the first stride can land during the bat recording (451 ms).
    // Wait for a visible stride beyond the impact, even on a late frame.
    if (
      !this.ran &&
      frame &&
      audibleRunner(frame) &&
      (this.impactAt === undefined ||
        speed === undefined ||
        broadcastElapsedAtProgress(speed, play, progress) -
          broadcastElapsedAtProgress(speed, play, this.impactAt) >=
          490)
    ) {
      this.ran = true;
      return "run";
    }
    // In a close late game the neutral swell crests about 1.3 s into
    // the final eight metres. Watch the third-base line and direction,
    // never the runner's projected destination or the post-play score.
    if (
      !this.swelled &&
      progress > PITCH_CONTACT &&
      progress < reactionAt &&
      play.before.inning >= 7 &&
      Math.abs(play.before.score[0] - play.before.score[1]) <= 1 &&
      isBatted(play) &&
      frame?.players.some((player) => player.position[0] <= 6 && headingHome(player))
    ) {
      this.swelled = true;
      return "anticipation";
    }
  }
}
