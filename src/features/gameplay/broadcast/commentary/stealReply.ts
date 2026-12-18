import type { Facts } from "./facts";
import { currentPairing, personalities } from "./personalities";
import type { CommentaryPlan, Conversation } from "./types";

/** An exchange earns a callback only after both voices finished. A runner
 * who reached second on a hit or a pinch runner inherits no such story. */
export function linkSteals(
  facts: Facts,
  memory: Conversation,
  plan: CommentaryPlan,
): CommentaryPlan {
  const { before, after, batting, fielding, outcome, player } = facts;
  if (outcome.kind === "flyout") {
    const note = memory.flyAtThird;
    const out = after.outLog.at(-1);
    if (
      !note ||
      note.pairing !== currentPairing() ||
      note.game !== before.gameInstanceId ||
      note.inning !== before.inning ||
      note.batting !== batting ||
      note.outs !== before.outs ||
      note.pitch > before.pitchKey ||
      note.batter !== facts.batterId ||
      !before.baseLayout[2] ||
      before.baseRunnerIds[2] !== note.runner ||
      after.baseRunnerIds.includes(note.runner) ||
      facts.runs !== 1 ||
      outcome.bunt ||
      after.gameOver ||
      facts.halfChanged ||
      after.outLog.length !== before.outLog.length + 1 ||
      !out?.isSacFly ||
      out.team !== batting ||
      out.playerId !== note.batter ||
      facts.batter === "the batter"
    )
      return plan;
    // The analyst suggested a fly ball, not a prediction of an out.
    // Leave the score to the second voice and the game-ending call alone.
    const analyst = personalities[note.pairing].analyst.split(" ")[0];
    return {
      ...plan,
      call: `There's your sacrifice fly, ${analyst}! ${facts.batter} brings him in!`,
    };
  }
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
  const pairing = currentPairing();
  return {
    ...plan,
    call,
    analysis,
    afterReply: () => {
      if (before.outs >= 2 || !facts.batterId) return;
      memory.flyAtThird = {
        game,
        inning,
        batting,
        runner,
        pairing,
        batter: facts.batterId,
        outs: before.outs,
        pitch: after.pitchKey,
      };
    },
    recordings: plan.recordings && { ...plan.recordings, detail: `${call} ${analysis}` },
  };
}
