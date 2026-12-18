import { Hit } from "@shared/constants/hitTypes";

import type { Facts } from "./facts";
import type { Clip } from "./voiceBank";

/** These are reactions to the live count. The two official logs don't give
 * a joint batting order, so only refer back to a walk with explicit evidence. */
export function observation({
  before,
  after,
  outcome,
  batting,
  full,
  pick,
}: Facts): { clip: Clip; text: string } | undefined {
  const { balls, strikes } = after;
  if (outcome.kind === "ball" && balls === 1 && !strikes && !before.outs) {
    const last = before.playLog.at(-1);
    if (
      last?.event === Hit.Walk &&
      last.team === batting &&
      last.inning === before.inning &&
      last.half === batting &&
      last.playerId &&
      before.baseLayout[0] &&
      before.baseRunnerIds[0] === last.playerId &&
      !before.suppressNextDecision
    )
      return { clip: "runnerOn", text: "A walk, and now ball one. Time to find the zone." };
  }
  // Give the analyst space to sit out routine pitches. Vary the observation
  // with the same deterministic choice as the rest of the booth.
  if (!pick(true, false, false, false)) return;
  if (outcome.kind === "double-play" && after.outs === 2 && !after.baseLayout.some(Boolean))
    return {
      clip: "savingBaseballs",
      text: "Two outs for the price of one. I like that kind of shopping.",
    };
  if (outcome.kind === "foul" && before.strikes === 2)
    return {
      clip: "spoiled",
      text: "You don't have to like that pitch. You just have to stay alive.",
    };
  if (full && (before.balls !== 3 || before.strikes !== 2) && !after.baseLayout.some(Boolean))
    return { clip: "payoff", text: "Something's gotta give. Unless it's foul, of course." };
  if (outcome.kind === "ball" && balls === 3 && !strikes)
    return { clip: "offMenu", text: "At three and oh? I'd make the pitcher come to me." };
  if (!balls && strikes === 2 && before.strikes === 1)
    return {
      clip: "noChase",
      text: "Oh and two. Tough spot. You still have to make 'em throw a strike.",
    };
}
