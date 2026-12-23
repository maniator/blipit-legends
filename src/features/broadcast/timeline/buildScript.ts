import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";
import type { Pacing } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";

import { addUmpires, assemble } from "./assemble";
import { awardFirst, playFoul, playTaken } from "./atBatEnd";
import { fillBench } from "./bench";
import { withBenchCall } from "./benchCalls";
import type { PitchingPlans } from "./bullpen";
import { fillPens } from "./bullpen";
import { celebrateWin } from "./celebration";
import { changePitcher, holdStage, pinchHit, pinchRun, shiftDefense } from "./ceremony";
import { keepCoaches, postCoaches } from "./coaches";
import { directBuildUp, directContact, directResult, showFeeling, talkUntil } from "./direction";
import { withFieldCalls } from "./fieldCalls";
import { gotAwayOf, playGotAway, wildStealOf } from "./gotAway";
import { retireSide } from "./halfEnd";
import { LOFT, playBall } from "./inPlay";
import { keepApart } from "./keepApart";
import type { SavedPlayerLooks } from "./physique";
import type { Delivery } from "./pitchSequence";
import { deliver, returnToPitcher, swingAsRecorded, swingAt } from "./pitchSequence";
import { recordedPitchOf } from "./recordedPitch";
import { ScriptDraft } from "./scriptDraft";
import { significanceOf } from "./significance";
import { skipsAhead } from "./skipsAhead";
import type { Stage } from "./stage";
import { playSteal } from "./steal";
import { playAsRecorded, recordedPlayOf } from "./trackPlay";
import { makeRoom, standDown, watchPlay } from "./watching";

export interface BuildOptions {
  /** Where the previous script left everyone; null when the broadcast joins the game here. */
  stage: Stage | null;
  pacing: Exclude<Pacing, "instant">;
  /** Somebody watches from the stands, who can hear the bullpens and look at them any time. */
  fromStands?: boolean;
  /** Who may relieve whom, for the bullpens. */
  plans?: PitchingPlans;
  /** How the players look, where that is saved. */
  saved?: SavedPlayerLooks;
}

/** How long the picture stays on the play once it is over. */
const TAIL = { realistic: 1.6, brisk: 0.7, fast: 0.2 } as const;
const BIG_TAIL = { realistic: 4, brisk: 2, fast: 0.6 } as const;

const keyOf = (event: PlayEvent): string => {
  const { before, inning, battingTeam } = event;
  return [
    "play",
    before.gameInstanceId ?? "",
    ...before.teams,
    inning,
    battingTeam,
    before.batterIndex[battingTeam],
    before.outs,
    before.balls,
    before.strikes,
    ...before.score,
    before.pitchKey ?? 0,
    event.kind,
  ].join(":");
};

const plan = (event: PlayEvent, options: BuildOptions): PlayScript => {
  const { stage, pacing, fromStands = false, plans } = options;
  const pens = (seconds: number) => ({ stage, plans, seconds, fromStands });
  const bench = (seconds: number) => ({ stage, seconds, fromStands });
  const draft = new ScriptDraft(event.before, options.saved);
  draft.significance = significanceOf(event);

  if (event.kind !== "pitch" && event.kind !== "steal") {
    holdStage(draft, event, stage);
    draft.hold(0, "P", "glove");
    const seconds =
      event.kind === "pitching_change"
        ? changePitcher(draft, event, { stage, pacing, fromStands, plans })
        : event.kind === "pinch_hitter"
          ? pinchHit(draft, event, { stage, pacing })
          : event.kind === "pinch_runner"
            ? pinchRun(draft, event, { stage, pacing })
            : event.kind === "defensive_shift"
              ? shiftDefense(draft, event, pacing)
              : 0.5;
    if (!stage || stage.coaches === event.battingTeam) keepCoaches(draft, event.battingTeam);
    addUmpires(draft, stage, { ready: seconds, edits: pacing !== "realistic" });
    draft.quiet.push([0, seconds]);
    if (event.kind === "session") draft.shot({ t: 0, kind: "overview", subject: null });
    directResult(draft, event, pacing);
    fillPens(draft, event, pens(seconds));
    fillBench(draft, event, bench(seconds));
    return draft.finish(event, seconds);
  }

  const edits = pacing !== "realistic";
  const vary = cosmeticFor(keyOf(event));
  const assembly = assemble(draft, event.before, { stage, pacing });
  if (event.kind === "pitch" && event.outcome === "intentional_walk") {
    const t = assembly.ready;
    draft.quiet.push([0, t]);
    draft.revealAt = t;
    draft.thrownAt = t;
    draft.shot({ t: 0, kind: "wide", subject: null });
    const end = awardFirst(draft, event, { t, hurried: pacing === "fast" });
    postCoaches(draft, event, { ...assembly, stage, edits, contactAt: null, over: end });
    directResult(draft, event, pacing);
    fillPens(draft, event, pens(end));
    fillBench(draft, event, bench(end));
    return draft.finish(event, end);
  }

  draft.quiet.push([0, assembly.ready]);
  const delivery = deliver(draft, event, { assembly, vary });
  draft.thrownAt = delivery.cross;
  directBuildUp(draft, event, { assembly, delivery, vary });
  let over = act(draft, event, { delivery, vary, hurried: pacing === "fast", stage, pacing });
  directResult(draft, event, pacing);

  const deadAt = over;
  const settled = event.kind === "pitch" && !event.result;
  if (settled) {
    if (draft.ball[draft.ball.length - 1].kind === "held" && pacing !== "fast")
      over = returnToPitcher(draft, over + 0.3);
  } else {
    over += draft.significance >= 0.4 ? BIG_TAIL[pacing] : TAIL[pacing];
  }
  if (pacing !== "fast") over = Math.max(over, showFeeling(draft, event, pacing));
  const talk = talkUntil(draft, event, pacing);
  const talksOn = talk > over;
  if (talksOn) over = talk;
  const contactAt = event.kind === "pitch" && event.outcome === "in_play" ? delivery.cross : null;
  // Before a celebration is planned, so that nobody runs through them.
  postCoaches(draft, event, { ...assembly, stage, edits, contactAt, over: deadAt });
  if (event.endsGame) over = celebrateWin(draft, event, { over, pacing, stage });
  else if (event.endsHalf) over = retireSide(draft, event, { over, pacing });
  // A ball over the fence or a runner safe at the bag leaves nothing to crouch for.
  const decided = event.kind === "steal" || (event.kind === "pitch" && event.result === "homerun");
  const relaxed = decided ? Math.min(deadAt, draft.revealAt + 0.5) : deadAt;
  if (contactAt !== null) watchPlay(draft, { contactAt, until: relaxed });
  standDown(draft, relaxed);
  // The longer everybody stays in the picture, the more of them cross on the way back.
  if (talksOn) keepApart(draft.actors.values(), { since: deadAt, until: over });
  if (event.kind === "pitch" && event.result === "homerun" && !event.endsGame)
    makeRoom(draft, { since: draft.revealAt, until: over });
  const duration = over + (settled ? 0.2 : 0);
  fillPens(draft, event, pens(duration));
  fillBench(draft, event, bench(duration));
  draft.quiet.push([relaxed, duration]);
  const script = draft.finish(event, duration);
  // At high speed a shout would still be going on in the next play.
  return pacing === "fast" ? script : withBenchCall(withFieldCalls(script));
};

/** Turns one typed event into the complete, synchronized picture of it. Pure. */
export const buildPlayScript = (event: PlayEvent, options: BuildOptions): PlayScript => {
  const script = plan(event, options);
  const { stage, fromStands } = options;
  // From a seat there is no other picture to cut to.
  return fromStands && skipsAhead(stage, script) ? { ...script, skips: true } : script;
};

const act = (
  draft: ScriptDraft,
  event: Extract<PlayEvent, { kind: "pitch" | "steal" }>,
  context: BuildOptions & {
    delivery: Delivery;
    vary: ReturnType<typeof cosmeticFor>;
    hurried: boolean;
  },
): number => {
  if (event.kind === "steal") {
    const wild = wildStealOf(event);
    return wild
      ? playGotAway(draft, event, { ...context, away: wild })
      : playSteal(draft, event, context);
  }
  if (event.outcome === "foul") return playFoul(draft, event, context);
  const away = gotAwayOf(event);
  if (away) return playGotAway(draft, event, { ...context, away });
  if (event.outcome !== "in_play") return playTaken(draft, event, context);
  const recorded = recordedPitchOf(event);
  if (recorded) swingAsRecorded(draft, context.delivery, recorded);
  else
    swingAt(draft, context.delivery, {
      motion: event.contact === "bunt" ? "bat_bunt" : "bat_swing",
      loft: LOFT[event.contact ?? "bunt"],
    });
  const play = recordedPlayOf(event);
  const over = play
    ? playAsRecorded(draft, event, { ...context, play })
    : playBall(draft, event, context);
  const { delivery, vary, pacing } = context;
  directContact(draft, event, { contactAt: delivery.cross, vary, pacing });
  return over;
};
