import type { AskKind, AskMap, Question, QuestionOf } from "@blipit/engine";
import type { DecisionType } from "@feat/gameplay/context/decisionTypes";
import type { GameAction, State } from "@feat/gameplay/context/gameStateTypes";
import { describePinchHitters } from "@feat/gameplay/context/pinchHitters";
import type { Strategy } from "@feat/gameplay/context/playerTypes";

/** The engine works with exact chances; the screens show whole percents. */
export const percent = (chance: number): number => Math.round(chance * 100);

/**
 * The first one is who the question is about where managers have a style, so the engine's order
 * holds there. Other games rank them as they always did.
 */
const pinchHitters = (view: State, { context }: QuestionOf<"pinchHitter">): DecisionType => {
  const shown = describePinchHitters(view);
  const candidates = shown.candidates.filter(({ id }) => context.bench.includes(id));
  const placeOf = ({ id }: { id: string }) => context.bench.indexOf(id);
  if (view.managers) candidates.sort((a, b) => placeOf(a) - placeOf(b));
  return { ...shown, candidates };
};

/** The engine's question as the decision panel and the notifications know it. */
export const decisionFor = (view: State, question: Question): DecisionType | null => {
  switch (question.kind) {
    case "steal": {
      const { to, chance } = question.context;
      return { kind: "steal", base: to === 2 ? 0 : 1, successPct: percent(chance) };
    }
    case "bunt":
    case "count30":
    case "count02":
      return { kind: question.kind };
    case "intentionalWalk":
      return { kind: "ibb" };
    case "pinchHitter":
      return pinchHitters(view, question);
    case "shift":
      return { kind: "defensive_shift" };
    // Pitching and batting yourself isn't part of Manager Mode.
    case "pitch":
    case "swing":
      return null;
  }
};

/** Sent along when nobody answered before the countdown ran out. */
export interface SkipDecision {
  timedOut?: boolean;
}

export interface Reply {
  value: AskMap[AskKind]["answer"];
}

/** What a button on the panel or on a notification says to the open question, if it fits it. */
export const replyTo = (
  question: Question,
  action: GameAction,
): Reply | "skip" | "timeout" | null => {
  const { kind } = question;
  switch (action.type) {
    case "skip_decision":
      return (action.payload as SkipDecision | undefined)?.timedOut ? "timeout" : "skip";
    case "steal_attempt":
      return kind === "steal" ? { value: "go" } : null;
    case "bunt_attempt":
      return kind === "bunt" ? { value: "bunt" } : null;
    case "intentional_walk":
      return kind === "intentionalWalk" ? { value: "walk" } : null;
    case "set_defensive_shift":
      return kind === "shift" ? { value: action.payload ? "shift" : "normal" } : null;
    case "set_pinch_hitter_strategy":
      return kind === "pinchHitter" ? { value: { style: action.payload as Strategy } } : null;
    case "set_one_pitch_modifier": {
      const wanted = action.payload as string;
      if (kind === "count30" && (wanted === "take" || wanted === "swing")) return { value: wanted };
      if (kind === "count02" && (wanted === "protect" || wanted === "normal"))
        return { value: wanted };
      return null;
    }
    default:
      return null;
  }
};
