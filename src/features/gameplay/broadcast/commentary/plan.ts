import { classicContactMs } from "@feat/gameplay/components/Ball/constants";
import {
  SPEED_FAST,
  SPEED_INSTANT,
  SPEED_NORMAL,
  SPEED_SLOW,
} from "@feat/gameplay/components/GameControls/constants";
import type { SimulationEvent } from "@feat/gameplay/context/simulationEvents";

import { awaitsRunner, broadcastOutcomeDelay } from "../model/play";
import {
  BROADCAST_FAST_PACE_MS,
  BROADCAST_REALISTIC_PACE_MS,
  HOME_RUN_EXCHANGE_MS,
} from "../pacingConstants";
import { analysisLine, scoreLine } from "./analyst";
import { observation } from "./banter";
import { playByPlay } from "./calls";
import { conversation } from "./conversation";
import { recordedExchange } from "./exchange";
import { commentaryFacts, type CommentaryOptions } from "./facts";
import { commentaryInterval } from "./pacing";
import { isPerformance } from "./performance";
import { matchup, radioLine, radioWrap } from "./radio";
import { linkSteals } from "./stealReply";
import type { CommentaryPlan } from "./types";

const routine = new Set(["ball", "called-strike", "swinging-strike", "foul"]);
const highlights = new Set(["double-play", "steal", "caught-stealing", "triple", "home-run"]);
const management = new Set(["substitution", "shift"]);

/** Collapse a tick to one call. There is no historical commentary queue.
 * The renderer and announcers share the contact clock, not a control channel. */
export function buildCommentary(
  events: readonly SimulationEvent[],
  options: CommentaryOptions,
): CommentaryPlan | null {
  const event = events.at(-1);
  const { speed } = options;
  if (!event || event.before.gameOver || speed <= SPEED_INSTANT) return null;
  const {
    outcome: { kind },
    before,
    after,
  } = event;
  const cadence = commentaryInterval(speed);
  const fast = cadence <= SPEED_FAST;
  const radio = options.style === "radio" && !fast;
  const stadiumIntro = options.directedBreak && speed >= BROADCAST_REALISTIC_PACE_MS;
  const action = events
    .slice(0, -1)
    .find((e) => management.has(e.outcome.kind) && e.after.pitchKey === before.pitchKey);
  const fullCount =
    after.balls === 3 && after.strikes === 2 && (before.balls !== 3 || before.strikes !== 2);
  const returning = options.conversation?.last?.pitch === before.pitchKey;
  // Leave air between pitches. At Fast skip routine calls entirely, including
  // two-strike fouls, so the speech gate doesn't turn every pitch into a delay.
  if (
    routine.has(kind) &&
    !action &&
    !options.explicit &&
    !radio &&
    (fast || (!returning && !fullCount && after.pitchKey % (cadence >= SPEED_SLOW ? 6 : 4) === 0))
  )
    return null;
  const facts = commentaryFacts(event, options);
  const memory = options.conversation;
  const recent = Math.max(memory?.last?.pitch ?? -10, memory?.asidePitch ?? -10);
  const note =
    after.pitchKey - recent > 7 && !facts.halfChanged && !(before.inning >= 7 && fullCount)
      ? observation(facts)
      : undefined;
  const fresh = note && !memory?.observations?.has(note.clip) ? note : undefined;
  const pressure = before.inning >= 7 && Math.abs(before.score[0] - before.score[1]) <= 1;
  const excited =
    facts.runs > 0 ||
    highlights.has(kind) ||
    after.gameOver ||
    (pressure && (kind === "strikeout" || kind === "double" || fullCount));
  let call = playByPlay(facts, radio, Boolean(stadiumIntro));
  let analysis: string | undefined;
  if (after.gameOver || (fast && facts.runs)) {
    call += " " + scoreLine(facts);
  } else if (action && routine.has(kind)) {
    const change = playByPlay(commentaryFacts(action, options));
    call = fast ? change : `${change} ${call}`;
  } else if (radio && facts.halfChanged && !facts.runs && !options.directedBreak) {
    analysis = radioWrap(facts);
  } else if (!fast) {
    analysis =
      (radio && !facts.runs && !facts.halfChanged ? radioLine(facts, stadiumIntro) : undefined) ??
      analysisLine(facts, options.directedBreak) ??
      fresh?.text;
    if (
      !radio &&
      routine.has(kind) &&
      !before.balls &&
      !before.strikes &&
      !analysis &&
      (!before.pitchKey || facts.pick(true, false, false))
    )
      analysis = matchup(facts, stadiumIntro);
  }
  const contact =
    speed === SPEED_NORMAL || speed === SPEED_SLOW ? classicContactMs(event.outcome) : null;
  const plan: CommentaryPlan = {
    call,
    analysis,
    recordings:
      options.recorded && !fast && !action
        ? recordedExchange(facts, {
            observation: fresh?.clip,
            paced: Boolean(stadiumIntro),
            radio,
            detailed: radio && !options.noDeviceVoices,
            noDevice: Boolean(options.noDeviceVoices),
            classic: speed === SPEED_NORMAL || speed === SPEED_SLOW,
            routine: routine.has(kind),
            callText: call,
          })
        : undefined,
    handoffMs: excited
      ? facts.walkOff
        ? 540
        : 400
      : fullCount
        ? 320
        : facts.pick(210, 240, 280, 310),
    delayMs: Math.max(
      contact ?? 0,
      broadcastOutcomeDelay(speed, {
        ...event.outcome,
        walkOff: facts.walkOff,
        scoreChanged: facts.runs > 0,
        // Classic already displays the settled bases. In 3D the analyst
        // can name the new base only once the runner has reached it.
        runnerAdvance:
          speed >= BROADCAST_FAST_PACE_MS &&
          awaitsRunner(kind, () =>
            after.baseLayout.some((occupied, i) => occupied && !before.baseLayout[i]),
          ),
        halfChanged: facts.halfChanged,
        gameOver: after.gameOver,
      }),
    ),
    energy: excited ? "excited" : routine.has(kind) ? "calm" : "normal",
  };
  if (isPerformance(plan.recordings?.call)) {
    plan.energy = "excited";
    // Give the crowd room before the other voice comes back in.
    plan.handoffMs = facts.walkOff ? 840 : facts.runs ? 610 : 340;
  }
  // The final line can follow a studio clip, a handoff and native voice
  // startup. No next pitch is waiting. Keep a bound for lost end events
  // without interrupting a slower device midway through the score.
  if (after.gameOver) plan.exchangeMs = Math.max(plan.exchangeMs ?? 0, 15_000);
  if (stadiumIntro && kind === "home-run") {
    // Use the time already available during the trot. With one mic open,
    // the full result must fit in that speaker's turn even when the bank
    // is unavailable. A played interjection keeps its own shorter detail.
    plan.exchangeMs ??= HOME_RUN_EXCHANGE_MS;
    if (options.leadMuted || options.analystMuted) {
      const complete = after.gameOver ? call : `${call} ${scoreLine(facts, true)}`;
      return options.leadMuted
        ? { ...plan, analysis: complete }
        : { ...plan, call: complete, analysis: undefined };
    }
  }
  // Radio has no visible scorebug to fall back on. If a live reading
  // misses the neural deadline, the device may only have time for one
  // turn. Put the score in that turn without delaying the next pitch.
  // A performed reaction still hands off its own detail when heard.
  // A device lead bypasses it, even with the studio analyst selected.
  const solo = !plan.recordings || (plan.recordings.detail && !plan.recordings.analysis);
  if (radio && facts.runs > 0 && !after.gameOver && solo && !options.leadMuted) {
    const lead =
      memory && !options.explicit && !action && kind === "flyout"
        ? linkSteals(facts, memory, plan)
        : plan;
    return { ...lead, call: lead.call + " " + scoreLine(facts, true), analysis: undefined };
  }
  if (fast || action || options.explicit || !memory) return plan;
  if (kind === "steal" || (kind === "flyout" && facts.runs)) return linkSteals(facts, memory, plan);
  const exchange = conversation(facts, memory, plan, radio);
  if (
    exchange === plan &&
    fresh &&
    (plan.analysis === fresh.text || plan.recordings?.analysis === fresh.clip)
  ) {
    exchange.afterReply = () => {
      (memory.observations ??= new Set()).add(fresh.clip);
      memory.asidePitch = after.pitchKey;
    };
  }
  return exchange;
}
