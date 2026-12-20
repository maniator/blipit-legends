import { scoreLine } from "./analyst";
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

/** Keep the inning and score in a short turn. The longer TV analysis
 * can miss the remaining speech window after a multi-part out call. */
export function radioWrap(facts: Facts) {
  const { before, after } = facts;
  const inning = ordinal(before.inning);
  const end = before.atBat ? `End of the ${inning}.` : `Middle of the ${inning}.`;
  if (after.inning > 9 && after.baseLayout[1])
    return `${after.atBat ? "Bottom" : "Top"} of the ${ordinal(after.inning)}. Runner at second.`;
  const score = after.score.some(Boolean) ? scoreLine(facts, true) : "No score.";
  return `${end} ${score}`;
}

/** One short radio handoff. Score, side changes, finals and management
 * already have their own calls. Never describe an uncommitted next pitch. */
export function radioLine(facts: Facts, stadiumIntro = false): string | undefined {
  const { before, after, outcome, batting, fielding, player, team } = facts;
  if (outcome.kind === "shift" || outcome.kind === "substitution") return;
  if (["foul", "called-strike", "swinging-strike", "ball"].includes(outcome.kind)) {
    if (before.balls || before.strikes) return;
    const opener = before.inning === 1 && !before.outs && !before.pitcherPitchCount[fielding];
    if (opener && !before.baseLayout.some(Boolean)) {
      const pitcher = player(fielding, facts.pitcherId);
      const hitter = player(batting, facts.batterId);
      if (pitcher && hitter) {
        if (batting) return `${pitcher} for ${team(fielding)}, facing ${hitter}.`;
        if (
          !before.pitchKey &&
          !before.playLog.length &&
          !before.outLog.length &&
          facts.teamName(0) &&
          facts.teamName(1)
        )
          return `${team(0)} at ${team(1)}. ${pitcher} faces ${hitter}.`;
      }
    }
    return matchup(facts, stadiumIntro);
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
