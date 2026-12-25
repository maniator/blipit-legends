import type { State } from "@feat/gameplay/context/index";
import type { BattedResult, PitchEvent, StealEvent } from "@feat/gameplay/context/playEvents";
import { battedBallOf } from "@feat/gameplay/context/playEvents";

import { isThrownOutTagging } from "../../timeline/tagUps";
import type { BoothLine, BoothRequest, Energy } from "../types";
import {
  ADVANCE_SECONDS,
  advanceLine,
  hasAdvance,
  isRunAndOut,
  outBehindTheRun,
  outOnFly,
  runnerGoes as tagsUp,
  runnerToo,
  scoresOnFly,
} from "./advances";
import * as closePitch from "./closePitch";
import type { BattedBall, Booth } from "./context";
import { asItHappens, pbp, PRIORITY, reply } from "./context";
import type { Deck } from "./deck";
import { positionWord, spokenPlayer } from "./names";
import { afterTheOuts } from "./outs";
import { CONTACT, FLIGHT_RADIO } from "./phrases/contact";
import { CHASE, GREAT_PLAY } from "./phrases/greatPlays";
import * as PITCH from "./phrases/pitches";
import * as RES from "./phrases/results";
import type { Whereabouts } from "./pitchSpot";
import { whereabouts } from "./pitchSpot";
import type { Tokens } from "./tokens";
import { countWords, flag, viewTokens } from "./tokens";
import type { BoothView } from "./view";
import { buildView } from "./view";
import { listOf, secondsFor, spell } from "./words";

type Contact = NonNullable<PitchEvent["contact"]>;

const TOWARD: Record<BattedBall["toward"], { field: string; side: string; chaser: string }> = {
  left: { field: "to left field", side: "to the left side", chaser: "the left fielder" },
  left_center: { field: "to left-center", side: "to the left side", chaser: "the center fielder" },
  center: { field: "to center field", side: "up the middle", chaser: "the center fielder" },
  right_center: {
    field: "to right-center",
    side: "to the right side",
    chaser: "the center fielder",
  },
  right: { field: "to right field", side: "to the right side", chaser: "the right fielder" },
};
/** Seconds from the bat to the first out of the quickest double plays, and a little more. */
const BEFORE_THE_OUT = 2.4;
/** How often he follows the fielder too, when somebody has to run for it. */
const CHASE_SHARE = 0.6;
/** The third out has its own lines. */
const OUT_NUMBER = ["", "one out", "two down", ""];
const BASE = ["first", "second", "third"] as const;

const fielderName = (booth: Booth, view: BoothView, ball?: BattedBall): string | undefined => {
  const role = ball?.fielder;
  const position = role ? positionWord(role) : undefined;
  if (!role || !position) return undefined;
  const slot = view.state.lineupPositions[view.fielding]?.indexOf(role) ?? -1;
  const id = role === "P" ? view.pitcherId : view.state.lineupOrder[view.fielding]?.[slot];
  const player = id ? spokenPlayer(view.state, view.fielding, id) : null;
  if (!player?.named) return `the ${position}`;
  const introduce = booth.style === "radio" || booth.deck.roll("fielder") < 0.4;
  return introduce ? `the ${position} ${player.short}` : player.short;
};

const ballTokens = (ball?: BattedBall): Tokens => ({
  toward: ball && TOWARD[ball.toward].field,
  towardSide: ball && TOWARD[ball.toward].side,
  ifCenter: flag(ball?.toward === "center"),
  ifGap: flag(ball?.toward === "left_center" || ball?.toward === "right_center"),
});

/** The ball is off the bat. Takes no outcome on purpose, so it cannot give one away. */
export const contact = (
  booth: Booth,
  presented: State,
  kind: Contact,
  ball?: BattedBall,
): BoothLine[] => {
  const view = buildView(presented);
  const tokens = {
    ...viewTokens(view),
    ...ballTokens(ball),
    // Outfielder in the ball's path, whoever ends up with it.
    fielder: ball && TOWARD[ball.toward].chaser,
  };
  const energy: Energy =
    kind === "deep_fly" ? "excited" : kind === "line_drive" ? "excited" : "engaged";
  // They may go for two, so he keeps it short on any ground ball that lets them.
  const grounder = kind === "weak_grounder" || kind === "hard_grounder";
  const forTwo = grounder && Boolean(presented.baseLayout[0]) && presented.outs < 2;
  const maxSeconds = Math.min(booth.available, forTwo ? BEFORE_THE_OUT : Infinity);
  const call = booth.deck.draw(CONTACT[kind], tokens, { maxSeconds });
  const flight =
    booth.style === "radio" && booth.available > 4
      ? booth.deck.draw(FLIGHT_RADIO[kind] ?? [], tokens)
      : null;
  const lines = asItHappens(pbp(flight ? `${call} ${flight}` : call, energy, PRIORITY.call));
  const left = booth.available - secondsFor(lines) - 0.3;
  if (!lines.length || !ball?.chased || flight || booth.deck.roll("chase") > CHASE_SHARE)
    return lines;
  const chase = booth.deck.draw(CHASE, tokens, { maxSeconds: left, strict: true });
  return [...lines, ...reply(pbp(chase, "excited", PRIORITY.call))];
};

/** The hitter's view of the game just after the play, before sides change. */
export const settledState = (event: PitchEvent | StealEvent): State => {
  const { before, after } = event;
  if (event.kind === "steal" && !event.endsHalf) return after;
  return {
    ...after,
    inning: before.inning,
    atBat: before.atBat,
    batterIndex: before.batterIndex,
    outs: Math.min(3, before.outs + event.outs),
  };
};

const countCall = (
  booth: Booth,
  event: PitchEvent,
  tokens: Tokens,
  where: Whereabouts,
): BoothLine[] => {
  const { deck, style } = booth;
  const { before, after, outcome } = event;
  const radio = style === "radio";
  const full = after.balls === 3 && after.strikes === 2;
  const tense = after.balls === 3 || after.strikes === 2;
  const quiet = !radio && !tense && deck.roll("quiet") < (outcome === "ball" ? 0.45 : 0.25);
  if (quiet) return [];
  const [plain, extra] =
    outcome === "ball"
      ? [PITCH.BALL, PITCH.BALL_RADIO]
      : outcome === "foul"
        ? [PITCH.FOUL, PITCH.FOUL_RADIO]
        : outcome === "called_strike"
          ? [PITCH.CALLED, PITCH.CALLED_RADIO]
          : [PITCH.WHIFF, PITCH.WHIFF_RADIO];
  const same = before.balls === after.balls && before.strikes === after.strikes;
  const bank = full && !same ? PITCH.FULL_COUNT : radio ? [...plain, ...extra] : plain;
  const text = deck.draw(
    bank.filter(where.allows),
    {
      ...tokens,
      count: countWords(after.balls, after.strikes),
      ballNumber: spell(after.balls),
      strikeNumber: spell(after.strikes),
      ifSame: flag(same),
    },
    { maxSeconds: booth.available },
  );
  return pbp(text, full ? "engaged" : "calm", PRIORITY.call);
};

/** A runner cut down at the plate, including one sent home on a pitch in the dirt. */
const outAtHome = (event: PitchEvent | StealEvent) =>
  event.moves.find((move) => {
    if (move.to !== "out" || move.from === "batter") return false;
    return move.outAt === 3 || (move.from === 2 && move.outAt === undefined);
  });

const runnerWord = (event: PitchEvent | StealEvent, id: string | null | undefined): string => {
  if (!id) return "the runner";
  const view = buildView(settledState(event));
  return spokenPlayer(view.state, view.batting, id).short;
};

/** Names the out at home. A recording is used when one exists. Otherwise one sentence is said. */
const homeOutCall = (booth: Booth, tokens: Tokens, maxSeconds = booth.available): BoothLine[] => {
  // A generic "caught stealing" never says it was at the plate.
  const bank = RES.STEAL.out.filter((line) => line.includes("{base}") || line.includes("{ifHome}"));
  const said = booth.deck.draw(
    bank,
    { ...tokens, base: "home", ifHome: flag(true), runner: tokens.runner ?? "the runner" },
    { maxSeconds },
  );
  if (said) return pbp(said, "excited", PRIORITY.call);
  return [
    {
      speaker: "play_by_play",
      text: "Out at home!",
      energy: "excited",
      priority: PRIORITY.call,
      unrecorded: true,
    },
  ];
};

const sayHitByPitch = (energy: Energy): BoothLine[] => [
  {
    speaker: "play_by_play",
    text: "Hit by the pitch.",
    energy,
    priority: PRIORITY.call,
    unrecorded: true,
  },
];

/** Says who scored if that is known and there is time for the names. */
const whoScored = (
  { deck }: Booth,
  bank: readonly string[],
  tokens: Tokens,
  maxSeconds: number,
): string | null =>
  deck.draw(
    bank.filter((t) => t.includes("{scorer")),
    tokens,
    { maxSeconds, strict: true },
  ) ?? deck.draw(bank, tokens, { maxSeconds });

const SHORT = { maxSeconds: 2.5, strict: true };
/** A home run needs no hurry: nobody pitches while the hitter goes around the bases. */
const TROT_SECONDS = 1.5;
/** Time kept free for saying that the inning or the game is over. */
const LAST_OUT_SECONDS = 1.8;
/** Time kept free for saying that a run came in. */
const RUN_SECONDS = 1.6;

/** Ways to say what the runs did to the score. */
const scoreBank = ({ before, after, battingTeam: team }: PitchEvent): readonly string[] => {
  const other = (1 - team) as 0 | 1;
  const wasBy = before.score[team] - before.score[other];
  const isBy = after.score[team] - after.score[other];
  if (isBy === 0) return RES.SWING_OF_SCORE.tied;
  if (wasBy > 0 || isBy < 0) return RES.SWING_OF_SCORE.plain;
  const first = before.score[0] + before.score[1] === 0 && before.inning <= 5;
  return first
    ? [...RES.SWING_OF_SCORE.first, ...RES.SWING_OF_SCORE.ahead]
    : RES.SWING_OF_SCORE.ahead;
};

/** The call of a sacrifice fly has the run in it, unless the catch was called by itself. */
const tellsTheRun = ({ caught }: Booth, { result, seq }: PitchEvent): boolean =>
  result === "sacrifice_fly" && caught !== seq;

const scoringLines = (
  booth: Booth,
  event: PitchEvent,
  tokens: Tokens,
  seconds: number,
): BoothLine[] => {
  const { deck } = booth;
  const { runs } = event;
  const homer = event.result === "homerun";
  const lines: BoothLine[] = [];
  if (homer && runs < 4) {
    lines.push(
      ...pbp(deck.draw(RES.HOMER_SIZE[runs === 1 ? "one" : "many"], tokens), "excited", 7),
    );
  } else if (!homer && event.result !== "walk" && !tellsTheRun(booth, event)) {
    const arrives = runs === 1 ? scoresOnFly(booth, event, seconds) : null;
    lines.push(
      ...pbp(
        arrives ?? whoScored(booth, RES.SCORING[runs === 1 ? "one" : "many"], tokens, seconds),
        "excited",
        PRIORITY.run,
      ),
    );
  }
  const bank = scoreBank(event);
  const swing = swings(event);
  lines.push(...pbp(deck.draw(bank, tokens), swing ? "excited" : "engaged", PRIORITY.score));
  return lines;
};

const finalCall = (booth: Booth, event: PitchEvent | StealEvent, tokens: Tokens): BoothLine[] => {
  const winner = event.after.score[0] > event.after.score[1] ? "away" : "home";
  const t: Tokens = { ...tokens };
  for (const [key, value] of Object.entries(tokens)) {
    if (key === winner || key.startsWith(`${winner}:`)) t[key.replace(winner, "winner")] = value;
  }
  return pbp(booth.deck.draw(RES.FINAL_OUT, t), "electric", PRIORITY.score);
};

const pitchTokens = (
  booth: Booth,
  view: BoothView,
  event: PitchEvent,
  ball?: BattedBall,
  { spot, dirt, corner }: Partial<Whereabouts> = {},
): Tokens => {
  const words = event.pitchType ? PITCH.PITCH_WORDS[event.pitchType] : [];
  const scored = event.moves.filter((m) => m.to === "home" && m.from !== "batter");
  const known = scored.flatMap((m) =>
    m.playerId ? [spokenPlayer(view.state, view.batting, m.playerId).short] : [],
  );
  const complete = known.length === scored.length;
  const grounder = event.contact === "weak_grounder" || event.contact === "hard_grounder";
  const left = event.moves.filter((m) => typeof m.to === "number").length;
  // "The first baseman to first" is not a throw.
  const fielder =
    event.result === "ground_out" && (ball?.fielder === "1B" || ball?.fielder === "batter")
      ? undefined
      : fielderName(booth, view, ball);
  return {
    ...viewTokens(view),
    ...ballTokens(ball),
    fielder,
    pitch: words[Math.floor(booth.deck.roll("pitch") * words.length)],
    outNumber: (!booth.outsFollow && OUT_NUMBER[view.state.outs]) || undefined,
    runs: spell(event.runs),
    scorer: complete && known.length === 1 ? known[0] : undefined,
    scorers: complete && known.length > 1 ? listOf(known) : undefined,
    left: left > 0 ? spell(left) : undefined,
    tiedAt: spell(view.state.score[0]),
    ifGround: flag(grounder),
    ifAir: flag(!grounder && event.contact !== "bunt"),
    ifLow: flag(spot === "low"),
    ifHigh: flag(spot === "high"),
    ifInside: flag(spot === "inside"),
    ifOutside: flag(spot === "outside"),
    ifNoRuns: flag(event.runs === 0),
    ifRocket: flag((battedBallOf(event)?.exitVelocity ?? 0) >= ROCKET_MPH),
    ifSecond: flag(event.moves.some((m) => m.outAt === 1)),
    ifEmpty: flag(!event.before.baseLayout.some(Boolean)),
    ifMiddle: flag(spot === "middle"),
    ifCorner: flag(corner),
    ifDirt: flag(dirt),
  };
};

/** Off the bat at this speed, a ball is hit about as hard as anybody hits one. */
const ROCKET_MPH = 95;

const outcomeBank = (event: PitchEvent): readonly string[] => {
  const { result, outcome, endsGame, runs, recorded } = event;
  const walkOff = endsGame && event.battingTeam === 1 && runs > 0;
  if (walkOff) return result === "homerun" ? RES.WALK_OFF_HOMER : RES.WALK_OFF;
  if (result === "walk") {
    if (outcome === "intentional_walk") return PITCH.INTENTIONAL_WALK;
    if (recorded?.call === "hitBatter")
      return runs > 0 ? PITCH.HIT_BATTER_FORCES_RUN : PITCH.HIT_BATTER;
    return runs > 0 ? PITCH.WALK_FORCES_RUN : PITCH.WALK;
  }
  if (result === "strikeout") {
    if (outcome === "called_strike") return PITCH.STRIKEOUT_LOOKING;
    return event.swung ? PITCH.STRIKEOUT_SWINGING : PITCH.STRIKEOUT_BUNT;
  }
  if (result === "homerun" && runs === 4) return RES.GRAND_SLAM;
  return RES.RESULT[result!];
};

const drawOutcome = (
  deck: Deck,
  event: PitchEvent,
  tokens: Tokens,
  maxSeconds: number,
): string | null => {
  const caughtOff = outOnFly(event);
  return (
    (caughtOff && deck.draw(caughtOff, tokens, { maxSeconds })) ??
    deck.draw(outcomeBank(event), tokens, { maxSeconds })
  );
};

/** Did these runs tie the game or change the lead? */
const swings = ({ runs, before, after, battingTeam: team }: PitchEvent): boolean => {
  const other = (1 - team) as 0 | 1;
  return (
    runs > 0 && before.score[team] <= before.score[other] && after.score[team] >= after.score[other]
  );
};

const callEnergy = (event: PitchEvent): Energy => {
  const { result, runs, endsGame, before, after } = event;
  const swing = swings(event);
  if (result === "homerun" || (endsGame && runs > 0)) return "electric";
  if (result === "triple" || (swing && before.inning >= 7)) return "electric";
  if (result === "double_play" || result === "double" || runs > 0) return "excited";
  if (isThrownOutTagging(event)) return "excited";
  if (result === "strikeout") return after.outs === 0 || before.inning >= 7 ? "excited" : "engaged";
  if (result === "single" || result === "line_out") return "engaged";
  return "calm";
};

/** "Murphy is retired." is a fine second half of a call, but nobody hears a catch in it. */
const tellsOfTheCatch = (words: string): boolean => !/^(\{\w+\})?\{batter\} is retired/.test(words);

/** The catch itself, called when it is made. What the runners do with it is still to be seen. */
export const catchMade = (booth: Booth, event: PitchEvent, ball?: BattedBall): BoothLine[] => {
  if (!event.result) return [];
  // Whether a runner is out as well is still to be seen, so only the catch counts.
  const view = buildView(settledState({ ...event, outs: 1 }));
  const tokens = pitchTokens(booth, view, event, ball);
  const { deck, available: maxSeconds } = booth;
  const great = ball?.great;
  const special = great ? deck.draw(GREAT_PLAY[great], tokens, { maxSeconds }) : null;
  const goes = special ? [] : tagsUp(booth, event, maxSeconds);
  if (goes.length) {
    booth.caught = booth.going = event.seq;
    return goes;
  }
  const { result } = event;
  const plain =
    result === "sacrifice_fly" || result === "double_play" ? "fly_out" : (result as BattedResult);
  const lines = pbp(
    special ?? deck.draw(RES.RESULT[plain].filter(tellsOfTheCatch), tokens, { maxSeconds }),
    great ? "electric" : "engaged",
    PRIORITY.call,
  );
  if (lines.length) booth.caught = event.seq;
  return lines;
};

export const pitchResult = (
  booth: Booth,
  event: PitchEvent,
  request: BoothRequest,
): BoothLine[] => {
  const { ball, close, shownAgain } = request;
  const view = buildView(settledState(event));
  const talker = event.result ? null : closePitch.wantsRemark(booth, request);
  const where = whereabouts(event, close, !!talker || (!!close && !!shownAgain));
  const tokens = pitchTokens(booth, view, event, ball, where);
  if (!event.result) {
    const thrownOut = outAtHome(event);
    if (thrownOut) {
      const lines = homeOutCall(booth, {
        ...tokens,
        runner: runnerWord(event, thrownOut.playerId),
      });
      if (event.endsHalf) {
        lines.push(
          ...pbp(booth.deck.draw(RES.LAST_OUT.retired, tokens), "engaged", PRIORITY.setup - 1),
        );
      }
      return lines;
    }
    const call = countCall(booth, event, tokens, where);
    if (!talker) return call;
    const said = closePitch.remark(booth, talker, request, booth.available - secondsFor(call));
    return call.length ? [...call, ...reply(said)] : said;
  }

  const { deck, available } = booth;
  // With a run in, who scored matters more than the catch.
  const great = event.runs === 0 && !outOnFly(event) ? ball?.great : null;
  const energy = great && great !== "turn" ? "electric" : callEnergy(event);
  const walkOff = event.endsGame && event.battingTeam === 1 && event.runs > 0;
  const scoring = event.runs > 0 && !walkOff && event.result !== "homerun";
  // Leave room to say that a run came in, and for the score too when it ties the game or
  // changes the lead.
  const moved = hasAdvance(event);
  const spare = event.result === "homerun" ? -TROT_SECONDS : moved ? ADVANCE_SECONDS : 0;
  const room = !scoring ? spare : swings(event) && available > 5 ? RUN_SECONDS + 2.4 : RUN_SECONDS;
  const special = great
    ? deck.draw(GREAT_PLAY[great], tokens, {
        maxSeconds:
          available - (event.endsHalf || event.endsGame ? LAST_OUT_SECONDS : Math.max(0, spare)),
      })
    : null;
  // A winning run is the whole call, whatever was said about the catch.
  const isCaught = booth.caught === event.seq && !walkOff;
  const last = event.endsHalf || event.endsGame ? LAST_OUT_SECONDS : 0;
  const rest = walkOff
    ? undefined
    : afterTheOuts(booth, event, { tokens, maxSeconds: available - last });
  const isCalled = isCaught || rest !== undefined;
  const outcome = isCaught ? runnerToo(booth, event, available - room) : rest;
  let lines = pbp(
    isCalled ? (outcome ?? null) : (special ?? drawOutcome(deck, event, tokens, available - room)),
    energy,
    PRIORITY.call,
  );
  if (!lines.length && event.recorded?.call === "hitBatter") lines = sayHitByPitch(energy);
  // A third strike or a fourth ball that got away can also cost a runner at the plate.
  const cutDown = event.outcome === "in_play" ? undefined : outAtHome(event);
  if (cutDown) {
    const runner = runnerWord(event, cutDown.playerId);
    lines.push(...homeOutCall(booth, { ...tokens, runner }, available - secondsFor(lines)));
  }
  const play = event.result && RES.RUN_IN_ONE[event.result as keyof typeof RES.RUN_IN_ONE];
  if (
    scoring &&
    play &&
    !isCalled &&
    !isRunAndOut(event) &&
    available - secondsFor(lines) < RUN_SECONDS
  ) {
    booth.sinceReset = 0;
    const tail = RES.RUN_IN_ONE_TAIL[event.runs === 1 ? "one" : "many"];
    const both = pbp(deck.draw(tail, { ...tokens, play }), energy, PRIORITY.call);
    // Not everything is recorded in one breath. Then the play itself comes first.
    if (both.length) lines = both;
    else {
      const bank = RES.SCORING[event.runs === 1 ? "one" : "many"];
      const words = [...lines.map(({ text }) => text), deck.draw(bank, tokens)];
      lines = pbp(words.filter(Boolean).join(" "), energy, PRIORITY.call);
    }
    if (event.endsGame) return [...lines, ...finalCall(booth, event, tokens)];
    // A tie or a new leader is worth running late for.
    const news = swings(event) ? deck.draw(scoreBank(event), tokens, SHORT) : null;
    return news && lines.length ? [{ ...lines[0], text: `${lines[0].text} ${news}` }] : lines;
  }
  if (walkOff) return lines;
  if (event.runs > 0) {
    booth.sinceReset = 0;
    if (isRunAndOut(event)) lines.push(...outBehindTheRun(booth, tokens));
    lines.push(...scoringLines(booth, event, tokens, available - secondsFor(lines)));
  }
  if (moved) {
    lines.push(...advanceLine(booth, view, event, tokens, available - secondsFor(lines)));
  }
  if (event.endsGame) return [...lines, ...finalCall(booth, event, tokens)];
  if (event.endsHalf) {
    const bank = tokens.left
      ? [...RES.LAST_OUT.stranded, ...RES.LAST_OUT.retired]
      : RES.LAST_OUT.retired;
    lines.push(...pbp(deck.draw(bank, tokens), "engaged", PRIORITY.setup - 1));
  }
  return lines;
};

export const stealResult = (booth: Booth, event: StealEvent): BoothLine[] => {
  const view = buildView(settledState(event));
  const move = event.moves.find((m) => (event.success ? m.to !== m.from : m.to === "out"));
  const target = event.success ? move?.to : move?.outAt;
  const atHome = target === "home" || target === 3 || Boolean(outAtHome(event));
  const runner = runnerWord(event, move?.playerId);
  const tokens: Tokens = {
    ...viewTokens(view),
    runner,
    base: atHome ? "home" : typeof target === "number" && target < 3 ? BASE[target] : undefined,
    ifHome: flag(atHome && !event.success),
    outNumber: OUT_NUMBER[event.before.outs + event.outs] || undefined,
  };
  const bank = event.success ? RES.STEAL.safe : RES.STEAL.out;
  const lines =
    event.success || !atHome
      ? pbp(
          booth.deck.draw(bank, tokens, { maxSeconds: booth.available }),
          "excited",
          PRIORITY.call,
        )
      : homeOutCall(booth, tokens);
  if (event.endsGame) return [...lines, ...finalCall(booth, event, tokens)];
  if (event.endsHalf) {
    lines.push(
      ...pbp(booth.deck.draw(RES.LAST_OUT.retired, tokens), "engaged", PRIORITY.setup - 1),
    );
  }
  return lines;
};

/** Runner breaks: everyone can see it, nobody knows how it ends. */
export const runnerGoes = (booth: Booth): BoothLine[] =>
  asItHappens(
    pbp(
      booth.deck.draw(RES.STEAL.go, {}, { maxSeconds: booth.available }),
      "excited",
      PRIORITY.call,
    ),
  );

export const reactionTokens = (booth: Booth, event: PitchEvent): Tokens =>
  pitchTokens(booth, buildView(settledState(event)), event);
