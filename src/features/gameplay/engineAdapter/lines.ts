import type { EventOf, OutMade } from "@blipit/engine";
import { pitchName } from "@feat/gameplay/constants/pitchTypes";
import {
  fieldDirection,
  type FieldPosition,
  isOutfielder,
  isWarningTrack,
} from "@feat/gameplay/context/ballInPlay/field";
import type { State } from "@feat/gameplay/context/gameStateTypes";
import {
  buildHandednessMatchup,
  getHandednessOutcomeModifiers,
  resolvePitcherHandedness,
  resolvePlayerHandedness,
} from "@feat/gameplay/context/handednessMatchup";
import type { BattedBallType } from "@feat/gameplay/context/pitchSimulation";
import type { Strategy } from "@feat/gameplay/context/playerTypes";
import { Hit } from "@shared/constants/hitTypes";

import { hitOf } from "./history";
import {
  contactOf,
  mistakeOf,
  type Play,
  positionOf,
  startOf,
  stepsOf,
  wasCaught,
  wasInAir,
} from "./play";
import { nameOf, type Side } from "./teams";

/*
 * Play-by-play in the words that the old engine uses, in the same order. Only what the
 * old engine can't do, such as an error or a wild pitch, has words of its own.
 */

const BASES = ["1st", "2nd", "3rd", "home"] as const;
const BAGS = ["first", "second", "third", "home"] as const;
const POSITIONS: Record<string, string> = {
  P: "pitcher",
  C: "catcher",
  "1B": "first baseman",
  "2B": "second baseman",
  "3B": "third baseman",
  SS: "shortstop",
  LF: "left fielder",
  CF: "center fielder",
  RF: "right fielder",
};

const runsLine = (runs: number): string[] =>
  runs === 0 ? [] : [runs === 1 ? "One run scores!" : `${runs} runs score!`];

const countLine = ({ call, over, pitch, bunt }: Play, before: State): string | null => {
  if (!pitch) return null;
  const say = (text: string) => `${pitchName(pitch.flight.kind)}, ${text}`;
  const strike = before.strikes + 1;
  const struckOut = over.ruling.batter === "strikeout";
  const safeAnyway = struckOut && !over.ruling.outs.some((out) => out.id === over.batter);
  switch (call) {
    case "ball":
      return say(before.balls === 3 ? "ball four. Take your base!" : `ball ${before.balls + 1}.`);
    case "hitBatter":
      return say("hits the batter. Take your base!");
    case "calledStrike":
    case "swingingStrike": {
      const how = call === "calledStrike" ? "called strike" : "swing and a miss. Strike";
      if (safeAnyway) return say(`${how} three, but the ball gets away! The batter is safe.`);
      return say(struckOut ? `${how} three! He's out!` : `${how} ${strike}.`);
    }
    case "foul":
      if (struckOut && bunt) return say("bunted foul. Strike three! He's out!");
      return say(strike > 2 ? "foul ball. The count stays." : `foul ball. Strike ${strike}.`);
    default:
      return null;
  }
};

/** Finishes "Grounder to ...". */
const TOWARD: Record<FieldPosition, string> = {
  P: "the mound",
  C: "the catcher",
  "1B": "first",
  "2B": "second",
  "3B": "third",
  SS: "short",
  LF: "left",
  CF: "center",
  RF: "right",
};
const BALLS: Record<BattedBallType, string> = {
  weak_grounder: "Grounder",
  hard_grounder: "Hard grounder",
  line_drive: "Line drive",
  pop_up: "Pop-up",
  medium_fly: "Fly ball",
  deep_fly: "Deep fly ball",
};
const FEET_PER_METRE = 3.28084;

const isSpot = (position: string | undefined): position is FieldPosition =>
  position !== undefined && position in TOWARD;

/** By name, or by position when the player has none. */
const fielderName = (play: Play, before: State, id: string): string => {
  const fielding = (1 - play.over.batting) as Side;
  const position = POSITIONS[positionOf(before, play, id)];
  return (
    before.playerOverrides[fielding][id]?.nickname ||
    (position ? `the ${position}` : nameOf(before, fielding, id))
  );
};

const capital = (text: string): string => `${text[0].toUpperCase()}${text.slice(1)}`;

/** Where the ball went, who got to it first and how, in words. */
const ballTo = (play: Play, before: State) => {
  const { over } = play;
  const contact = contactOf(play);
  const [x, z] = over.landing ?? [0, 0];
  const angle = (Math.atan2(x, -z) * 180) / Math.PI;
  // Whoever had the ball first. One who only got a glove on it is told of when it was an error.
  const [first] = stepsOf(play, "fielded");
  const held = first && positionOf(before, play, first.by);
  const spot = isSpot(held) ? held : over.fieldedBy;
  const who = first ? fielderName(play, before, first.by) : "the defense";
  const diver = stepsOf(play, "missed").find(({ how }) => how === "dive");
  return {
    spot,
    direction: fieldDirection(angle),
    // The fence is only where the outfielders are.
    track:
      spot !== null &&
      isOutfielder(spot) &&
      isWarningTrack(angle, Math.hypot(x, z) * FEET_PER_METRE),
    effort: first?.effort ?? "routine",
    ball: contact && contact !== "bunt" ? BALLS[contact] : "Bunt",
    diver: diver && capital(fielderName(play, before, diver.by)),
    to: spot ? TOWARD[spot] : fieldDirection(angle),
    who,
    Who: capital(who),
    /** The same play always reads the same, and plays don't all read alike. */
    pick: (options: string[]): string => options[over.pitchNo % options.length],
  };
};

const hitLine = (play: Play, before: State, hit: Exclude<Hit, Hit.Walk>): string => {
  if (play.bunt && hit === Hit.Single) return "Bunt single!";
  const { spot, direction, ball, to, who, Who, effort, diver, pick } = ballTo(play, before);
  const grounded = !wasInAir(play);
  if (hit === Hit.Homerun)
    return spot
      ? `Deep to ${direction}, still rolling... inside-the-park home run!`
      : `Deep to ${direction}... that ball is gone! Home run!`;
  if (hit === Hit.Double && !spot)
    return `Deep to ${direction}, it hops the wall. Ground-rule double.`;
  const bases = { [Hit.Single]: "single", [Hit.Double]: "double", [Hit.Triple]: "triple" }[hit];
  if (diver && spot && isOutfielder(spot))
    return `${ball}! ${diver} dives and misses. That's a ${bases}.`;
  if (hit !== Hit.Single)
    return grounded
      ? `${ball} gets through to ${direction}. That's a ${bases}!`
      : `${ball} to ${direction}, and it gets down. That's a ${bases}!`;
  if (spot && !isOutfielder(spot)) {
    if (effort === "dive")
      return `Diving stop by ${who}, but the batter beats it out. Infield single!`;
    if (!grounded) return `${ball} drops in near ${to}. Base hit!`;
    return stepsOf(play, "threw").some(({ to: base }) => base === 1)
      ? `${ball} to ${to}. ${Who}'s throw is late. Infield single!`
      : `${ball} to ${to}, and there's no play. Infield single!`;
  }
  if (grounded) return `${ball} gets through to ${to}. Base hit!`;
  return pick([
    `${ball} drops in ${to} field. Base hit!`,
    `${ball} to ${direction}, that's a single.`,
  ]);
};

const catchLine = (play: Play, before: State): string => {
  if (play.bunt) return "Bunt popped up. Out!";
  if (play.over.robbed) return "Up over the wall, and a home run is taken away!";
  if (play.over.ruling.outs.some(({ how }) => how === "infieldFly"))
    return "Pop-up on the infield. Infield fly rule, the batter is out.";
  const { to, who, Who, effort, track, pick, ...told } = ballTo(play, before);
  // However low it was hit, a ball that is caught never touched the ground.
  const ball = wasInAir(play) ? told.ball : "Low liner";
  if (effort === "dive") return `${ball} to ${to}. ${Who} dives... and makes the catch!`;
  if (effort === "leap") return `${ball} to ${to}. ${Who} leaps and grabs it!`;
  if (track) return `${ball} to ${to}. ${Who} hauls it in at the warning track.`;
  if (effort === "running") return `${ball} to ${to}. ${Who} makes the catch on the run.`;
  return pick([
    `${ball} to ${to}. ${Who} has it.`,
    `${ball} to ${to}, caught by ${who}.`,
    `${ball} to ${to}. ${Who} puts it away.`,
  ]);
};

const errorLines = (play: Play, before: State): string[] => {
  const [who] = play.over.errors;
  if (who === undefined) return [];
  const how = mistakeOf(play, who);
  const name = fielderName(play, before, who);
  const hit = hitOf(play.over.ruling.batter) !== undefined;
  const dropped = hit ? "bobbles it" : wasInAir(play) ? "drops it" : "can't handle it";
  const did = how === "throw" ? "throws it away" : dropped;
  const safe = play.over.ruling.batter === "error" ? " The batter is safe." : "";
  return [`${capital(name)} ${did}!`, `Error on ${name}.${safe}`];
};

/** After an error on a hit: who got further than the hit alone was worth. */
const movedUpLine = (play: Play, before: State, hit: Exclude<Hit, Hit.Walk>): string[] => {
  const { ruling, batter, errors } = play.over;
  if (errors.length === 0) return [];
  const worth = { [Hit.Single]: 1, [Hit.Double]: 2, [Hit.Triple]: 3, [Hit.Homerun]: 4 }[hit];
  const reached = [
    ...ruling.bases.flatMap((runner, base) => (runner ? [{ id: runner.id, bag: base + 1 }] : [])),
    ...ruling.runs.map(({ id }) => ({ id, bag: 4 })),
  ];
  const further = reached.filter(({ id, bag }) => {
    const from = startOf(before, play, id);
    return from !== null && bag - (from === "batter" ? 0 : from + 1) > worth;
  });
  const batterToo = further.some(({ id }) => id === batter);
  if (batterToo && further.length > 1) return ["Everyone moves up."];
  if (batterToo) return ["The batter takes another base."];
  return further.length > 0 ? ["That lets a runner take another base."] : [];
};

/** Runners put out on the bases, apart from the force that the play's own line already tells. */
const runnersOut = (outs: OutMade[], play: Play): string[] =>
  outs.map(({ id, how, at }) => {
    if (how === "doubledOff") return "Runner doubled off!";
    const who = id === play.over.batter ? "Batter" : "Runner";
    return at === null ? `${who} tagged out!` : `${who} thrown out at ${BASES[at - 1]}!`;
  });

const hitLines = (play: Play, before: State, hit: Exclude<Hit, Hit.Walk>): string[] => {
  const { ruling, batter } = play.over;
  const from = (id: string) => startOf(before, play, id);
  const lines = [hitLine(play, before, hit)];
  // A runner who takes an extra base gets a line of their own.
  const extra = hit === Hit.Single ? 1 : hit === Hit.Double ? 0 : null;
  const bonus = ruling.runs.filter(({ id }) => extra !== null && from(id) === extra);
  if (bonus.length > 0)
    lines.push(
      extra === 1 ? "Runner on second scores!" : "Runner scores from first on the double!",
    );
  const others = ruling.runs.length - bonus.length;
  if (bonus.length === 0) lines.push(...runsLine(others));
  else if (others > 0)
    lines.push(others === 1 ? "Another run scores too!" : `${others} more runs score!`);
  const third = ruling.bases[2]?.id;
  if (hit === Hit.Single && third && third !== batter && from(third) === 0)
    lines.push("Runner stretches to third!");
  return [
    ...lines,
    ...errorLines(play, before),
    ...movedUpLine(play, before, hit),
    ...runnersOut(ruling.outs, play),
  ];
};

const caughtLines = (play: Play, before: State): string[] => {
  const { ruling } = play.over;
  const lines = [catchLine(play, before)];
  const from = (id: string | undefined) => (id ? startOf(before, play, id) : null);
  const sacrifice = ruling.batter === "sacrificeFly" && ruling.runs.some((r) => from(r.id) === 2);
  if (sacrifice) lines.push("Runner tags up from third. Sacrifice fly! One run scores.");
  lines.push(...runsLine(ruling.runs.length - (sacrifice ? 1 : 0)));
  // With two outs the runners go on contact, and the catch ends the half before they get anywhere.
  const third = before.outs + ruling.outs.length >= 3 ? undefined : ruling.bases[2]?.id;
  if (from(third) === 1) lines.push("Runner tags up from second to third!");
  const others = ruling.outs.filter((out) => out.id !== play.over.batter);
  const doublePlay = others.length === 1 ? ["Double play!"] : [];
  return [...lines, ...errorLines(play, before), ...runnersOut(others, play), ...doublePlay];
};

const groundLines = (play: Play, before: State): string[] => {
  const { ruling, batter } = play.over;
  const bunt = play.bunt;
  const runs = runsLine(ruling.runs.length);
  const errors = errorLines(play, before);
  const { outs } = ruling;
  const grounded = contactOf(play)?.endsWith("grounder") ?? true;
  const { ball, to, who, Who, effort, spot, pick } = ballTo(play, before);
  const start = `${ball} to ${to}`;
  // A ball in the air that nobody caught, but that still got someone out.
  const late = `${start} drops, but the throw is in time`;
  const dive = effort === "dive";
  if (ruling.batter === "error") {
    const [did, ...rest] = errors;
    const told = did && !bunt && spot ? [`${start}. ${did}`, ...rest] : errors;
    return [...told, ...runs, ...runnersOut(outs, play)];
  }
  const doublePlay = () => {
    if (bunt) return "Bunted into a double play!";
    if (!grounded) return `${late}. Double play!`;
    return dive
      ? `Diving stop by ${who}! They turn the double play!`
      : `${start}. ${Who} starts it... double play!`;
  };
  if (outs.length >= 2) return [doublePlay(), ...runs, ...errors];
  const choice = () => {
    if (bunt) return "Fielder's choice! Lead runner thrown out, batter reaches first safely.";
    const at = outs[0]?.at;
    if (!grounded) return `${late}${at ? ` at ${BAGS[at - 1]}` : ""}, fielder's choice.`;
    return at
      ? `${start}. ${Who} gets the runner at ${BAGS[at - 1]}, fielder's choice.`
      : `${start}. ${Who} gets the runner, fielder's choice.`;
  };
  if (ruling.batter === "fieldersChoice") {
    const allSafe = "Fielder's choice, and everyone is safe!";
    return [outs.length > 0 ? choice() : allSafe, ...runs, ...errors];
  }
  if (ruling.batter === "sacrificeBunt")
    return ["Sacrifice bunt! Runner(s) advance.", ...runs, ...errors];
  const first = () => {
    if (bunt) return "Bunt fielded, out at first.";
    if (!grounded) return `${late}. Out at first.`;
    if (outs[0]?.how === "tag")
      return `${start}. ${Who} takes care of it, and the batter is tagged out.`;
    if (dive) return `Diving stop by ${who}! The throw... out at first!`;
    if (spot === "1B") return `${start}. ${Who} takes care of it, out at first.`;
    return pick([
      `${start}. ${Who} throws, out at first.`,
      `${start}, out at first.`,
      `${start}. ${Who} makes the play, out at first.`,
    ]);
  };
  // The lead runner was the only one out, and it wasn't scored a fielder's choice.
  const others = outs.filter((out) => out.id !== batter);
  if (others.length > 0) return [choice(), ...runs, ...errors];
  return [first(), ...runs, ...errors];
};

const battedLines = (play: Play, before: State): string[] => {
  const hit = hitOf(play.over.ruling.batter);
  const lines =
    hit !== undefined && hit !== Hit.Walk
      ? hitLines(play, before, hit)
      : wasCaught(play)
        ? caughtLines(play, before)
        : groundLines(play, before);
  return lines;
};

/** What happened on the bases with no ball in play: a steal, or a pitch that got away. */
const baseLines = (play: Play, before: State): string[] => {
  const { ruling, steal, away, batter } = play.over;
  const lines: string[] = [];
  if (steal) lines.push(steal.safe ? "Safe! Steal successful!" : "Caught stealing!");
  if (away)
    lines.push(`${away === "wildPitch" ? "Wild pitch" : "Passed ball"}! Runner(s) advance.`);
  lines.push(...runsLine(ruling.runs.length));
  if (play.over.errors.length > 0) lines.push(...errorLines(play, before));
  const known = [batter, ...(steal && !steal.safe ? [steal.runner] : [])];
  const others = ruling.outs.filter(({ id }) => !known.includes(id));
  return [...lines, ...runnersOut(others, play)];
};

/** Everything said about one pitch, or an intentional walk, up to the number of outs. */
export const playLines = (play: Play, before: State): string[] => {
  const { ruling, batting } = play.over;
  const lines: string[] = [];
  if (!play.pitch) {
    const team = before.teamLabels[batting === 0 ? 1 : 0];
    lines.push(`${team} manager issues an intentional walk.`, ...runsLine(ruling.runs.length));
  } else {
    if (play.goingFrom !== null) lines.push(`Steal attempt from ${BASES[play.goingFrom]}...`);
    if (play.squared) lines.push("Batter squares to bunt...");
    const count = countLine(play, before);
    if (count) lines.push(count);
    lines.push(...(play.call === "inPlay" ? battedLines(play, before) : baseLines(play, before)));
  }
  if (ruling.outs.length > 0)
    lines.push(["One out.", "Two outs.", "Three outs."][before.outs + ruling.outs.length - 1]);
  return lines;
};

export const halfLines = (start: EventOf<"halfStart">, view: State): string[] => {
  if (start.inning === 1 && start.batting === 0) return [];
  const lines = [`${view.teamLabels[start.batting]} are now up to bat!`];
  if (start.runnerOnSecond) lines.push("Tiebreak rule: runner placed on 2nd base.");
  return lines;
};

export const endLines = (end: EventOf<"gameEnd">, before: State): string[] => {
  const [away, home] = end.score;
  const winner = before.teamLabels[home > away ? 1 : 0];
  if (end.walkOff) return [`Walk-off! ${winner} win!`];
  if (home > away && before.atBat === 0)
    return [`${winner} win! No need to play the bottom of the ${before.inning}th.`];
  return [`That's the ball game! ${winner} win!`];
};

/** Batter's edge against the pitcher who is in, in percent. */
const edge = (view: State, side: Side, id: string) => {
  const other = (1 - side) as Side;
  const pitcher = view.rosterPitchers[other][view.activePitcherIdx[other]];
  const hand = resolvePitcherHandedness(view.handednessByTeam[other][pitcher], pitcher);
  const bats = resolvePlayerHandedness(view.handednessByTeam[side][id], id);
  const pct = getHandednessOutcomeModifiers(buildHandednessMatchup(bats, hand)).promptDeltaPct;
  return { hand, pct };
};

/** Pitches after which a pitcher counts as tired, from how soon the computer changes pitchers. */
const tiredAfter = (quickHook: number, starter: boolean): number =>
  starter ? 105 - 50 * quickHook : 36 - 20 * quickHook;

const changeReason = (
  change: EventOf<"changed">,
  view: State,
  quickHook: number,
): string | null => {
  const { side, by, as } = change;
  if (by !== "computer") return null;
  if (as === "pitch") {
    const starter = view.pitcherGameLog[side].length <= 1;
    if (view.pitcherPitchCount[side] >= tiredAfter(quickHook, starter))
      return "pitcher fatigue becoming a concern";
    return view.inning >= 7 ? "looking fresh arm late in the game" : "looking for a fresh arm";
  }
  if (as === "run") return "fresh legs on the bases";
  if (edge(view, side, change.in).pct > 0) return "pinch hitter with the platoon edge";
  return (view.resolvedMods[side][change.in]?.contactMod ?? 0) > 0
    ? "pinch hitter with a strong contact bat"
    : "best pinch hitter available";
};

/** `view` is the game just before the change. */
export const changeLine = (change: EventOf<"changed">, view: State, quickHook: number): string => {
  const { side, as, out } = change;
  const team = view.teamLabels[side];
  const [on, off] = [nameOf(view, side, change.in), nameOf(view, side, out)];
  const reason = changeReason(change, view, quickHook);
  const suffix = reason ? ` (${reason})` : "";
  if (as === "pitch") return `${team} manager: ${on} now pitching${suffix}.`;
  if (as !== "run") return `${team}: ${on} in for ${off}${suffix}.`;
  const base = BASES[view.baseRunnerIds.indexOf(out)];
  return `${team}: ${on} in to run for ${off} at ${base}${suffix}.`;
};

/** `sent` tells a new batter from the one who was up already, told only how to hit. */
export const styleLine = (view: State, side: Side, style: Strategy, sent: boolean): string => {
  const batter = nameOf(view, side, view.lineupOrder[side][view.batterIndex[side]]);
  return sent
    ? `${view.teamLabels[side]} manager: Pinch hitter in, playing ${style} strategy.`
    : `${view.teamLabels[side]} manager: ${batter} hits with the ${style} strategy.`;
};

export const shiftLine = (view: State, side: Side): string =>
  `${view.teamLabels[side]} manager: Defensive shift on. The infield moves to the pull side.`;

/** Why the computer manager did something, as told after the play. */
export const computerLine = (
  { kind, value, seat }: EventOf<"decided">,
  view: State,
): string | null => {
  const said = (why: string) => `The manager: ${why}.`;
  switch (kind) {
    case "steal":
      return said("high-percentage steal opportunity");
    case "bunt":
      return said("sacrifice bunt in close late game");
    case "intentionalWalk":
      return said("intentional walk to set up the force out");
    case "pinchHitter": {
      const { send } = value as { send: string };
      const { hand, pct } = edge(view, seat.side, send);
      const name = nameOf(view, seat.side, send);
      return said(`${name} in as pinch hitter vs ${hand}HP (${pct >= 0 ? "+" : ""}${pct}%)`);
    }
    default:
      return null;
  }
};
