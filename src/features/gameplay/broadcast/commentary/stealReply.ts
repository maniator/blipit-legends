import type { Facts } from "./facts";
import type { CommentaryPlan, Conversation } from "./types";

/** An exchange earns a callback only after both voices finished. A runner
 * who reached second on a hit or a pinch runner inherits no such story. */
export function linkSteals(
  facts: Facts,
  memory: Conversation,
  plan: CommentaryPlan,
): CommentaryPlan {
  const { before, after, batting, fielding, outcome, player } = facts;
  if (outcome.kind !== "steal") return plan;
  const runner = before.baseRunnerIds[outcome.targetBase - 2];
  if (!runner || after.baseRunnerIds[outcome.targetBase - 1] !== runner) return plan;
  const { gameInstanceId: game, inning } = before;
  if (outcome.targetBase === 2) {
    const pitch = after.pitchKey;
    return {
      ...plan,
      afterReply: () => {
        memory.stolenSecond = { runner, pitch, game, inning, batting };
      },
    };
  }
  const last = memory.stolenSecond;
  if (
    !last ||
    last.game !== game ||
    last.pitch !== before.pitchKey ||
    last.runner !== runner ||
    last.batting !== batting ||
    last.inning !== inning
  )
    return plan;
  const name = player(batting, runner);
  if (!name) return plan;
  const margin = before.score[batting] - before.score[fielding];
  const stakes =
    margin === -1
      ? "tie it"
      : margin === 0 && batting === 1 && inning >= 9
        ? "win it"
        : margin === 0
          ? "give them the lead"
          : "bring him home";
  const analysis =
    before.outs < 2 ? `A fly ball could ${stakes}.` : "No sacrifice fly with two down.";
  const call = `${name} takes third, too!`;
  return {
    ...plan,
    call,
    analysis,
    recordings: plan.recordings && { ...plan.recordings, detail: `${call} ${analysis}` },
  };
}
