import type { FlightCall } from "../commentary/performance";
import type { BroadcastFrame, BroadcastPlay } from "../model";
import { ATTEMPT, isAttempt, PITCH_CONTACT } from "../model/actionClock";
import { broadcastElapsedAtProgress } from "../model/play";
import { headingHome, timedFlightCall } from "./cueDirector";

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
    const close = before.inning >= 7 && Math.abs(before.score[0] - before.score[1]) <= 1;
    const closeGrounder = close && play.contact === "ground" && play.kind !== "foul";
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
      // Leave half a second between the chosen voice's last word and
      // the catch or clearance. A two-second pause split the call in two.
      const call = through ? "through" : timedFlightCall(frame, p, play, speed, 500);
      if (call) {
        this.seenBall = true;
        this.spokeAt = broadcastElapsedAtProgress(speed, play, p);
        return call;
      }
    }
    if (!close || this.seenRunner || p < 0.61 || p > 0.86) return;
    const tag =
      play.kind === "flyout" &&
      before.outs < 2 &&
      frame.players.some((player) => player.hands?.holding === "glove");
    if (!closeGrounder && !tag) return;
    const going = frame.players.find(headingHome);
    if (
      !going ||
      going.position[0] <= 5 ||
      going.position[0] >= (tag ? 18 : 16) ||
      (tag && going.base !== 3)
    )
      return;
    const now = broadcastElapsedAtProgress(speed, play, p);
    if (now - this.spokeAt < 2100 || broadcastElapsedAtProgress(speed, play, 0.98) - now < 1750)
      return;
    this.seenRunner = true;
    return tag ? "tagUp" : "comingHome";
  }
}
