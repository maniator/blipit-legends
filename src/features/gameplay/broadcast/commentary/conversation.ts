import type { Facts } from "./facts";
import { currentPairing, type Pairing } from "./personalities";
import type { CommentaryPlan } from "./types";
import type { Clip } from "./voiceBank";
import { BOOTH_CLIPS } from "./voiceIndex";

type Topic = "patience" | "protect" | "traffic" | "run";
interface Remark {
  pairing: Pairing;
  topic: Topic;
  inning: number;
  batting: 0 | 1;
  batterId: string;
  pitcherId: string;
  pitch: number;
}

/** Per-game memory. Only a completed exchange earns a callback. */
export interface Conversation {
  last?: Remark;
  discussed?: Set<Topic>;
  observations?: Set<Clip>;
  asidePitch?: number;
  earlierWalk?: Remark;
}

/** A question can follow a short recorded count. A synthesized lead reads
 * the count and the question in one breath. Allow room for both handoffs. */
function withQuestion(plan: CommentaryPlan, prompt: Clip, answer: Clip) {
  const first = plan.recordings?.call;
  if (!first) return;
  const duration = (id: Clip) => BOOTH_CLIPS[id][1];
  if (duration(first) + duration(prompt) + duration(answer) > 6.86) return;
  return { call: first, prompt, analysis: answer };
}

function sameMatchup(remark: Remark | undefined, facts: Facts) {
  return (
    remark &&
    remark.pairing === currentPairing() &&
    remark.batting === facts.batting &&
    remark.batterId === facts.batterId &&
    remark.pitcherId === facts.pitcherId
  );
}

function response(facts: Facts, memory: Conversation, plan: CommentaryPlan) {
  const { last } = memory;
  const { before, after, outcome } = facts;
  if (
    !last ||
    !sameMatchup(last, facts) ||
    last.inning !== before.inning ||
    last.pitch !== before.pitchKey ||
    after.pitchKey !== before.pitchKey + 1
  )
    return;
  const classic = last.pairing === "classic";
  function reply(answer: string, analysis: Clip, call = plan.recordings?.call): CommentaryPlan {
    return { ...plan, analysis: answer, recordings: call ? { call, analysis } : undefined };
  }
  if (last.topic === "patience" && before.balls === 3 && before.strikes === 0) {
    if (outcome.kind === "walk" && !outcome.intentional)
      return {
        ...reply(
          classic
            ? "I'd love to take credit. I didn't throw it."
            : "The easiest trip to first is the one you don't swing for.",
          "safeBall",
          plan.recordings && "patienceBall",
        ),
        call: classic ? "And there's ball four. Good call." : "Ball four. Patience pays off.",
        afterReply: () => {
          memory.earlierWalk = last;
        },
      };
    if (outcome.kind === "called-strike")
      return reply(
        classic
          ? "That's the price of patience, Grant."
          : "Still a hitter's count. I'd take that trade.",
        "strikeAnswer",
      );
    if (outcome.kind === "swinging-strike" || outcome.kind === "foul")
      return {
        ...reply(
          classic ? "I don't think I have a vote down there." : "Well, so much for my advice.",
          "batBack",
        ),
        call:
          outcome.kind === "foul"
            ? "Swings away and fouls it off. Three and one."
            : "Took a cut at it! Three and one.",
      };
  }
  if (last.topic === "protect" && before.strikes === 2 && outcome.kind === "foul")
    return reply(
      classic
        ? "And every foul costs that arm another pitch."
        : "That's the idea. Buy yourself another pitch.",
      "makingWork",
    );
}

/** Pick from actual, already revealed situations. A discarded play or an
 * interrupted answer cannot become something the booth remembers saying. */
export function conversation(
  facts: Facts,
  memory: Conversation,
  plan: CommentaryPlan,
  radio: boolean,
) {
  const { before, after, batting, batterId, pitcherId, outcome, player } = facts;
  if (
    facts.runs ||
    facts.halfChanged ||
    after.gameOver ||
    plan.energy === "excited" ||
    !batterId ||
    !pitcherId ||
    before.pendingDecision ||
    after.pendingDecision
  )
    return plan;
  const callback = response(facts, memory, plan);
  if (callback) return callback;
  if (
    !["ball", "called-strike", "swinging-strike", "foul"].includes(outcome.kind) ||
    !before.pitchKey ||
    after.pitchKey !== before.pitchKey + 1 ||
    facts.full
  )
    return plan;
  const { last, earlierWalk } = memory;
  const name = player(batting, batterId);
  if (
    earlierWalk &&
    name &&
    sameMatchup(earlierWalk, facts) &&
    earlierWalk.inning < before.inning &&
    !before.balls &&
    !before.strikes
  ) {
    return {
      ...plan,
      analysis: `Remember that three-oh take by ${name}? It earned a walk. I'd make this pitcher come to me again.`,
      recordings: plan.recordings && { call: plan.recordings.call },
      afterReply: () => {
        memory.earlierWalk = undefined;
      },
    };
  }
  if (last && after.pitchKey - last.pitch < 15) return plan;
  const pairing = currentPairing();
  const classic = pairing === "classic";
  const firstPitch = !before.balls && !before.strikes;
  if (radio && firstPitch) return plan;
  function ask(
    topic: Topic,
    question: string,
    answer: string,
    prompt: Clip,
    reply: Clip,
  ): CommentaryPlan {
    if (memory.discussed?.has(topic)) return plan;
    const recordings = withQuestion(plan, prompt, reply);
    if (plan.recordings && !recordings) return plan;
    const remark = {
      topic,
      pairing,
      inning: before.inning,
      batting,
      batterId,
      pitcherId,
      pitch: after.pitchKey,
    };
    return {
      ...plan,
      call: `${plan.call} ${question}`,
      analysis: answer,
      recordings,
      handoffMs: 230,
      afterReply: () => {
        memory.last = remark;
        (memory.discussed ??= new Set()).add(topic);
      },
    };
  }
  if (after.balls === 3 && !after.strikes && outcome.kind === "ball")
    return ask(
      "patience",
      classic ? "Would you give the green light here, Tess?" : "Dana, are you taking all the way?",
      classic
        ? "Only if it's the one pitch you want. Otherwise, take it."
        : "I'd take it. Let's see a strike first.",
      "chance",
      "green",
    );
  if (after.balls === 1 && after.strikes === 2 && before.strikes === 1 && outcome.kind !== "ball")
    return ask(
      "protect",
      classic ? "What's the plan now?" : "How do you protect here?",
      classic
        ? "I'd shorten up. Give yourself a little extra time."
        : "I'd give up a little power to cover that outside edge.",
      "wantedFight",
      "shorten",
    );
  if (after.outs >= 2 || after.strikes > 1 || after.balls > 1) return plan;
  const [first, second, third] = after.baseLayout;
  if (first && !second && !third && firstPitch) {
    const go = facts.pick(true, false);
    return ask(
      "run",
      classic ? "Tess, are you running here?" : "I like a steal here. Do you?",
      go
        ? "I'd go. Take the double play out of it."
        : classic
          ? "I'd stay put, Grant. Make them turn two."
          : "I wouldn't, Miles. Give the hitter a chance to find a gap.",
      "firstTalk",
      go ? "go" : "stay",
    );
  }
  if (after.baseLayout.filter(Boolean).length === 2)
    return ask(
      "traffic",
      classic
        ? "Two aboard. Do you change the plan?"
        : "A chance to do some damage here. What do you want?",
      classic
        ? "I want contact here. The defense has to make a play."
        : "Something I can drive. I'd leave the edges alone.",
      "leadPressure",
      "pressureReply",
    );
  return plan;
}
