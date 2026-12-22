import type { CheckedSwing, EventOf, Foul, OutMade } from "@blipit/engine";
import { pitchName } from "@feat/gameplay/constants/pitchTypes";
import type { State } from "@feat/gameplay/context/gameStateTypes";
import {
  buildHandednessMatchup,
  getHandednessOutcomeModifiers,
  resolvePitcherHandedness,
  resolvePlayerHandedness,
} from "@feat/gameplay/context/handednessMatchup";
import type { Strategy } from "@feat/gameplay/context/playerTypes";
import { Hit } from "@shared/constants/hitTypes";

import { hitOf } from "./history";
import { contactOf, mistakeOf, type Play, positionOf, startOf, wasCaught, wasInAir } from "./play";
import { nameOf, type Side } from "./teams";

/*
 * Play-by-play in the words that today's engine uses, in the same order. Only what today's
 * engine can't do, such as an error or a wild pitch, has words of its own.
 */

const BASES = ["1st", "2nd", "3rd", "home"] as const;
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

/** What a batter who tried to hold up is said to have done, and who said so. */
const checkWords = ({ went, by }: CheckedSwing): string => {
  if (by === "plate") return went ? "tries to hold up, but he went" : "checks his swing";
  const ruled = went ? "he went" : "he held up";
  return `checks his swing, and the ${by}-base umpire says ${ruled}`;
};

const foulWords = ({ kind, launch }: Foul): string => {
  const side = launch.spray < 0 ? "third" : "first";
  switch (kind) {
    case "line":
      return `foul ball down the ${side}-base side`;
    case "stands":
      return `foul ball into the stands on the ${side}-base side`;
    case "pop":
      return "foul ball, popped up out of reach";
    case "foot":
      return "foul ball into the dirt at the plate";
    default:
      return "foul ball straight back";
  }
};

const countLine = (
  { call, check, foul, over, pitch, bunt }: Play,
  before: State,
): string | null => {
  if (!pitch) return null;
  const say = (text: string) => `${pitchName(pitch.flight.kind)} — ${text}`;
  const strike = before.strikes + 1;
  const balls = before.balls + 1;
  const held = check ? `${checkWords(check)} — ` : "";
  const struckOut = over.ruling.batter === "strikeout";
  const safeAnyway = struckOut && !over.ruling.outs.some((out) => out.id === over.batter);
  switch (call) {
    case "ball":
      return say(held + (before.balls === 3 ? "ball four — take your base!" : `ball ${balls}.`));
    case "hitBatter":
      return say("hits the batter. Take your base!");
    case "calledStrike":
    case "swingingStrike": {
      const swing = check ? `${held}strike` : "swing and a miss — strike";
      const how = call === "calledStrike" ? `${held}called strike` : swing;
      if (safeAnyway) return say(`${how} three, but the ball gets away! The batter is safe.`);
      return say(struckOut ? `${how} three! He's out!` : `${how} ${strike}.`);
    }
    case "foulTip":
      return say(
        `foul tip into the glove — strike ${struckOut ? "three! He's out!" : `${strike}.`}`,
      );
    case "foul": {
      const where = foul && !bunt ? foulWords(foul) : "foul ball";
      if (struckOut && bunt) return say("bunted foul — strike three! He's out!");
      // A foul that somebody got a glove on and dropped wasn't out of reach.
      const what = over.errors.length > 0 ? "foul ball" : where;
      return say(strike > 2 ? `${what} — count stays.` : `${what} — strike ${strike}.`);
    }
    default:
      return null;
  }
};

const FLY_OUTS = {
  pop_up: "Popped it up — that's an out.",
  line_drive: "Line drive — snagged for the out!",
  medium_fly: "Fly ball — caught for the out.",
  deep_fly: "Long fly ball — hauled in at the warning track.",
};
const FAR_HITS = {
  [Hit.Double]: "Into the gap — that's a double!",
  [Hit.Triple]: "Deep drive to the warning track — he's in with a triple!",
  [Hit.Homerun]: "That ball is GONE — home run!",
};

const singleLine = (contact: ReturnType<typeof contactOf>): string => {
  if (contact === "bunt") return "Bunt single!";
  if (contact === "weak_grounder") return "Tapper sneaks through — infield single!";
  if (contact === "hard_grounder") return "Sharp grounder finds a hole — single!";
  return "He lines it into the outfield — base hit!";
};

const errorLines = (play: Play, before: State): string[] => {
  const [who] = play.over.errors;
  if (who === undefined) return [];
  const how = mistakeOf(play, who);
  const fielding = (1 - play.over.batting) as Side;
  const spot = positionOf(before, play, who);
  const name = POSITIONS[spot] ? `the ${POSITIONS[spot]}` : nameOf(before, fielding, who);
  const Name = `${name[0].toUpperCase()}${name.slice(1)}`;
  const hit = hitOf(play.over.ruling.batter) !== undefined;
  const dropped = hit ? "bobbles it" : wasInAir(play) ? "drops it" : "can't handle it";
  const did = how === "throw" ? "throws it away" : dropped;
  const safe = play.over.ruling.batter === "error" ? " The batter is safe." : "";
  return [`${Name} ${did}!`, `Error on ${name}.${safe}`];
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
  const lines = [hit === Hit.Single ? singleLine(contactOf(play)) : FAR_HITS[hit]];
  // A runner who takes an extra base gets a line of their own.
  const extra = hit === Hit.Single ? 1 : hit === Hit.Double ? 0 : null;
  const bonus = ruling.runs.filter(({ id }) => extra !== null && from(id) === extra);
  if (bonus.length > 0)
    lines.push(
      extra === 1 ? "Runner on second scores!" : "Runner scores from first on the double!",
    );
  lines.push(...runsLine(ruling.runs.length - bonus.length));
  const third = ruling.bases[2]?.id;
  if (hit === Hit.Single && third && third !== batter && from(third) === 0)
    lines.push("Runner stretches to third!");
  return [...lines, ...errorLines(play, before), ...runnersOut(ruling.outs, play)];
};

const caughtLines = (play: Play, before: State): string[] => {
  const { ruling } = play.over;
  const contact = contactOf(play);
  const lines: string[] = [];
  if (contact === "bunt") lines.push("Bunt popped up — out!");
  else if (play.foul)
    lines.push(
      contact === "pop_up"
        ? "Popped up foul — caught for the out!"
        : "Foul fly — chased down for the out!",
    );
  else lines.push(FLY_OUTS[contact as keyof typeof FLY_OUTS] ?? FLY_OUTS.line_drive);
  const from = (id: string | undefined) => (id ? startOf(before, play, id) : null);
  const sacrifice = ruling.batter === "sacrificeFly" && ruling.runs.some((r) => from(r.id) === 2);
  if (sacrifice) lines.push("Runner tags up from third — sacrifice fly! One run scores.");
  lines.push(...runsLine(ruling.runs.length - (sacrifice ? 1 : 0)));
  // With two outs the runners go on contact, and the catch ends the half before they get anywhere.
  const third = before.outs + ruling.outs.length >= 3 ? undefined : ruling.bases[2]?.id;
  if (from(third) === 1) lines.push("Runner tags up from second to third!");
  const others = ruling.outs.filter((out) => out.id !== play.over.batter);
  return [...lines, ...errorLines(play, before), ...runnersOut(others, play)];
};

const groundLines = (play: Play, before: State): string[] => {
  const { ruling, batter } = play.over;
  const bunt = play.bunt;
  const runs = runsLine(ruling.runs.length);
  const errors = errorLines(play, before);
  const { outs } = ruling;
  const grounded = contactOf(play)?.endsWith("grounder") ?? true;
  // A ball in the air that nobody caught, but that still got someone out.
  const start = grounded
    ? "Ground ball to the infield"
    : "Nobody catches it, but the throw is in time";
  if (ruling.batter === "error") return [...errors, ...runs, ...runnersOut(outs, play)];
  if (outs.length >= 2)
    return [bunt ? "Bunted into a double play!" : `${start} — double play!`, ...runs, ...errors];
  if (ruling.batter === "fieldersChoice") {
    const line = bunt
      ? "Fielder's choice! Lead runner thrown out — batter reaches first safely."
      : `${start} — fielder's choice.`;
    const allSafe = "Fielder's choice — everyone is safe!";
    return [outs.length > 0 ? line : allSafe, ...runs, ...errors];
  }
  if (ruling.batter === "sacrificeBunt")
    return ["Sacrifice bunt! Runner(s) advance.", ...runs, ...errors];
  const first = bunt ? "Bunt fielded — out at first." : `${start} — out at first.`;
  // The lead runner was the only one out, and it wasn't scored a fielder's choice.
  const others = outs.filter((out) => out.id !== batter);
  if (others.length > 0)
    return [
      bunt
        ? "Fielder's choice! Lead runner thrown out — batter reaches first safely."
        : `${start} — fielder's choice.`,
      ...runs,
      ...errors,
    ];
  return [first, ...runs, ...errors];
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
  ruling.outs.forEach((_, i) => {
    const outs = before.outs + i + 1;
    if (outs < 3) lines.push(outs === 1 ? "One out." : "Two outs.");
  });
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
  if (edge(view, side, change.in).pct > 0) return "pinch hitter — platoon edge";
  return (view.resolvedMods[side][change.in]?.contactMod ?? 0) > 0
    ? "pinch hitter — strong contact bat"
    : "pinch hitter — best available";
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

export const styleLine = (view: State, side: Side, style: Strategy): string =>
  `${view.teamLabels[side]} manager: Pinch hitter in — playing ${style} strategy.`;

export const shiftLine = (view: State, side: Side): string =>
  `${view.teamLabels[side]} manager: Defensive shift deployed — outfield repositioned.`;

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
      return said("intentional walk — set up the force out");
    case "shift":
      return said("defensive shift deployed");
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
