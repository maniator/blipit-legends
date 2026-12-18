import type { BroadcastCue } from "@feat/gameplay/broadcast/audio";
import {
  type BroadcastFrame,
  type BroadcastPlay,
  isBatted,
  PITCH_CONTACT,
} from "@feat/gameplay/broadcast/model";

interface CueSample {
  play: BroadcastPlay | null;
  progress: number;
  silent: boolean;
  frame?: BroadcastFrame;
}

/** Cheer for the home team; never infer the result from narration or geometry. */
function crowdReaction(play: BroadcastPlay): BroadcastCue | undefined {
  const homeBatting = play.before.atBat === 1;
  const scored = play.after.score[play.before.atBat] > play.before.score[play.before.atBat];
  if (play.kind === "home-run" || play.walkOff || scored) return homeBatting ? "cheer" : "groan";
  switch (play.kind) {
    case "single":
    case "double":
    case "triple":
    case "steal":
      return homeBatting ? "applause" : "gasp";
    case "flyout":
    case "groundout":
    case "double-play":
    case "fielder-choice":
    case "strikeout":
    case "caught-stealing":
      return homeBatting ? "groan" : "applause";
  }
}

/** Presentation-local cue timing, never called by the gameplay engine.
 * A late frame emits the latest crossed cue, not a backlog of missed sounds. */
export class CueDirector {
  private eventKey?: string;
  private previous = 0;
  private ran = false;
  private slid = false;

  update({ play, progress, silent, frame }: CueSample): BroadcastCue | undefined {
    if (!play) return;
    if (this.eventKey !== play.eventKey) {
      this.eventKey = play.eventKey;
      this.previous = 0;
      this.ran = this.slid = false;
    }
    const before = this.previous;
    this.previous = Math.max(this.previous, progress);
    if (
      progress <= before ||
      silent ||
      progress >= 1 ||
      ["other", "shift", "substitution"].includes(play.kind)
    ) {
      if (silent) this.ran = this.slid = true;
      return;
    }

    const crossed = (point: number) => before < point && progress >= point;
    // Reaction after actual fielding or scoring; the crowd doesn't independently
    // decide how the play ended. Intentional walks only react if a run scores.
    if (crossed(0.9)) {
      const reaction = crowdReaction(play);
      if (reaction) return reaction;
    }
    const stealing = play.kind === "steal" || play.kind === "caught-stealing";
    if (
      (stealing && crossed(0.85)) ||
      (play.kind === "double-play" && crossed(0.97)) ||
      (["groundout", "double-play", "fielder-choice"].includes(play.kind) &&
        play.forceBase !== undefined &&
        crossed(0.82)) ||
      (["groundout", "double-play", "fielder-choice", "flyout"].includes(play.kind) &&
        crossed(0.69)) ||
      (["single", "double", "triple"].includes(play.kind) && crossed(0.87))
    ) {
      return "glove";
    }
    if (!play.intentionalWalk && !stealing && crossed(PITCH_CONTACT)) {
      return isBatted(play) ? "bat" : "glove";
    }
    // Only play footstep or dirt Foley when a corresponding actor's animation
    // is actually sampled. Never imply a slide/catch that was not presented.
    if (!this.slid && frame?.players.some(({ motion }) => motion === "slide")) {
      this.slid = true;
      return "slide";
    }
    if (!this.ran && frame?.players.some(({ motion }) => motion === "run")) {
      this.ran = true;
      return "run";
    }
  }
}
