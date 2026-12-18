import { type Facts, ordinal } from "./facts";
import { batterLine } from "./playerContext";

/** One useful detail per plate appearance keeps the next pitch audible. */
export function matchup(facts: Facts) {
  const { before, batting, fielding, batterId, pitcherId, player, position, jersey, team, pick } =
    facts;
  const line = batterLine(facts);
  if (line) return line;
  const batter = player(batting, batterId);
  const pitcher = player(fielding, pitcherId);
  const half = `${before.atBat ? "Bottom" : "Top"} of the ${ordinal(before.inning)}.`;
  if (!batter)
    return pitcher ? `${half} ${pitcher} on the mound.` : `${half} ${team(batting)} at bat.`;
  const role = position(batting, batterId);
  const uniform = jersey(batting, batterId);
  const hitter = [role && `the ${role}`, batter, uniform].filter(Boolean).join(", ");
  if (!pitcher) return `At the plate for ${team(batting)}, ${hitter}.`;
  if (role || uniform) {
    if (!before.pitchKey) return `${pitcher} faces ${hitter}.`;
    const card = [uniform, batter, role].filter(Boolean).join(", ");
    return pick(
      `Here's ${hitter}.`,
      `${batter}, ${[role, uniform].filter(Boolean).join(", ")}.`,
      `Now up, ${card}.`,
    );
  }
  return pick(
    `${half} ${pitcher} faces ${batter}.`,
    `${pitcher} working to ${batter} here in the ${ordinal(before.inning)}.`,
  );
}

/** One short radio handoff. Score, side changes, finals and management
 * already have their own calls. Never describe an uncommitted next pitch. */
export function radioLine(facts: Facts): string | undefined {
  const { before, after, outcome, batting, player } = facts;
  if (outcome.kind === "shift" || outcome.kind === "substitution") return;
  if (["foul", "called-strike", "swinging-strike", "ball"].includes(outcome.kind)) {
    if (!before.balls && !before.strikes) return matchup(facts);
    return;
  }
  const bases = after.baseLayout.flatMap((taken, index) => (taken ? [ordinal(index + 1)] : []));
  const outs = ["Nobody out", "One away", "Two away"][after.outs];
  if (!outs) return;
  if (!bases.length) return `${outs}. Bases empty.`;
  if (bases.length === 3) return `${outs}, bases loaded.`;
  if (bases.length === 1) {
    const id = after.baseRunnerIds[after.baseLayout.findIndex(Boolean)];
    const runner = id && player(batting, id);
    if (runner && outcome.kind !== "steal" && runner !== facts.batter)
      return `${outs}. ${runner} at ${bases[0]}.`;
  }
  return `${outs}. ${bases.length > 1 ? "Runners" : "Runner"} on ${bases.join(" and ")}.`;
}
