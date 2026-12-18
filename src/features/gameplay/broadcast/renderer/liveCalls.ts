import type { FlightCall } from "../commentary/performance";
import type { BroadcastFrame, BroadcastPlay } from "../model";
import { ATTEMPT, isAttempt, PITCH_CONTACT } from "../model/actionClock";
import { broadcastElapsedAtProgress } from "../model/play";
import { timedFlightCall } from "./cueDirector";

/** One observation of the break or batted ball, then room for a runner
 * approaching home on a close play. Never read the post-play scoreboard
 * to decide if the lead should sound excited. */
export class LiveCalls {
  private event?: string;
  private seenBall = false;
  private seenRunner = false;
  private spokeAt = -Infinity;
  observe(
    frame: BroadcastFrame,
    p: number,
    play: BroadcastPlay,
    speed: number,
  ): FlightCall | undefined {
    if (this.event !== play.eventKey) {
      this.event = play.eventKey;
      this.seenBall = this.seenRunner = false;
      this.spokeAt = -Infinity;
    }
    if (isAttempt(play.kind)) {
      if (this.seenRunner || p < ATTEMPT.break + 0.045 || p >= ATTEMPT.release) return;
      const runner = frame.players.find((actor) => actor.attempt && actor.motion === "run");
      if (!runner?.attempt) return;
      this.seenRunner = true;
      return runner.attempt.destination === 3 ? "triesThird" : "runnerGoes";
    }
    const { before } = play;
    const closeGrounder =
      before.inning >= 7 &&
      Math.abs(before.score[0] - before.score[1]) <= 1 &&
      play.contact === "ground" &&
      play.kind !== "foul";
    if (!this.seenBall) {
      const [x, y, z] = frame.ball;
      const through =
        closeGrounder &&
        p > PITCH_CONTACT &&
        p < 0.64 &&
        y < 1.3 &&
        z > Math.abs(x) &&
        Math.hypot(x, z) > 39 &&
        !frame.players.some((actor) => actor.hands?.holding);
      const call = through ? "through" : timedFlightCall(frame, p, play, speed);
      if (call) {
        this.seenBall = true;
        this.spokeAt = broadcastElapsedAtProgress(speed, play, p);
        return call;
      }
    }
    if (!closeGrounder || this.seenRunner || p < 0.61 || p > 0.86) return;
    // The third-to-home line is x=z, facing toward decreasing x and z.
    const going = frame.players.some(
      ({ position: [x, , z], motion, role, heading }) =>
        role === "runner" &&
        motion === "run" &&
        x > 5 &&
        x < 16 &&
        Math.abs(x - z) < 1.4 &&
        Math.sin(heading) < -0.4 &&
        Math.cos(heading) < -0.4,
    );
    if (!going) return;
    const now = broadcastElapsedAtProgress(speed, play, p);
    if (now - this.spokeAt < 2100 || broadcastElapsedAtProgress(speed, play, 0.98) - now < 1750)
      return;
    this.seenRunner = true;
    return "comingHome";
  }
}
