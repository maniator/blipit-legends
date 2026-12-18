import { type Facts, ordinal } from "./facts";
import { batterLine } from "./playerContext";

/** The ballpark PA has the lineup card. Give the analyst a baseball
 * question to consider, even for a hitter with no recorded history. */
function approach(facts: Facts, hitter: string, pitcher: string) {
  const { before, after, pick } = facts;
  const [first, second, third] = before.baseLayout;
  if (third && before.outs < 2)
    return `With a runner at third, I'd look for something ${hitter} can lift.`;
  if ((second || third) && before.outs === 2)
    return pick(
      `${hitter} can bring in a run with a single here.`,
      `With two down, ${pitcher} can strand that run right here.`,
    );
  if (first && before.outs < 2)
    return `I'd work down to ${hitter}. A ground ball could get them two.`;
  if (after.balls === 1)
    return pick(
      `If I'm ${hitter}, I'm making ${pitcher} throw me a strike.`,
      `${hitter} can afford to wait for a pitch to drive.`,
    );
  if (after.strikes === 1)
    return pick(
      `This is where I'd change speeds on ${hitter}.`,
      `${pitcher} has room to try the edge against ${hitter}.`,
    );
  return `${pitcher} working to ${hitter}.`;
}

/** One useful detail per plate appearance keeps the next pitch audible. */
export function matchup(facts: Facts, stadiumIntro = false) {
  const { before, batting, fielding, batterId, pitcherId, player, position, jersey, team, pick } =
    facts;
  // With two out the lead runner can break on contact. Put a name to
  // the potential winning run before a subsequent play develops.
  if (
    batting === 1 &&
    before.inning >= 9 &&
    before.outs === 2 &&
    before.score[0] === before.score[1]
  ) {
    const base = before.baseLayout[2] ? 2 : 1;
    const id = before.baseLayout[base] && before.baseRunnerIds[base];
    const runner = id && id !== batterId && player(batting, id);
    if (runner) return `${runner} is the winning run at ${ordinal(base + 1)}.`;
  }
  const line = batterLine(facts);
  if (line) return line;
  const batter = player(batting, batterId);
  const pitcher = player(fielding, pitcherId);
  const half = `${before.atBat ? "Bottom" : "Top"} of the ${ordinal(before.inning)}.`;
  if (!batter)
    return pitcher ? `${half} ${pitcher} on the mound.` : `${half} ${team(batting)} at bat.`;
  if (stadiumIntro && pitcher) return approach(facts, batter, pitcher);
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
export function radioLine(facts: Facts, stadiumIntro = false): string | undefined {
  const { before, after, outcome, batting, player } = facts;
  if (outcome.kind === "shift" || outcome.kind === "substitution") return;
  if (["foul", "called-strike", "swinging-strike", "ball"].includes(outcome.kind)) {
    if (!before.balls && !before.strikes) return matchup(facts, stadiumIntro);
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
