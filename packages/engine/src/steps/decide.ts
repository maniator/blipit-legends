import {
  buntBrain,
  hookBrain,
  isBetterBat,
  isLightBat,
  isPitchForStyle,
  isPitchToRunOn,
  isWorthABat,
  pinchHitterBrain,
  pinchRunnerBrain,
  rankBench,
  rankPinchHitters,
  stealNeeds,
  strategyBrain,
  styledHook,
  styledStealNeeds,
  walkBrain,
  wantsBuntAsked,
  wantsPinchHitterAsked,
  wantsStealAsked,
  wantsWalkAsked,
} from "../brains";
import type {
  Answer,
  AskKind,
  AskMap,
  DecidedBy,
  Game,
  ManagerStyle,
  PitchPlan,
  Player,
  PlayerId,
  Question,
  Side,
  Strategy,
  SwingAnswer,
} from "../contract";
import { playerOf } from "../people";
import { awardFirst } from "../referee";
import { stealChance } from "./forecast";
import { bringIn, changePitcher } from "./orders";
import { AFTER_WALK, FRESH_HALF, isHeld, manager, markOf, NO_STEAL, ONCE_A_BATTER } from "./seats";
import {
  batterId,
  batterNow,
  batting,
  emit,
  fielding,
  go,
  hitterNow,
  pitcherNow,
  type Work,
} from "./work";

type ManagerKind = Exclude<AskKind, "pitch" | "swing">;

const lineupOf = (game: Game): Player[] =>
  game.now.teams[batting(game)].batting.map((id) => hitterNow(game, id));

const styleOf = (game: Game, side: Side): ManagerStyle | undefined =>
  game.setup.teams[side].manager;

/** Whoever is on the mound has to pitch on, so nobody bats or runs for him in passing. */
const isOnMound = (game: Game, side: Side, id: PlayerId): boolean =>
  game.now.teams[side].fielders.P === id;

const benchOf = (game: Game, style: ManagerStyle) => {
  const side = batting(game);
  const { bench } = game.now.teams[side];
  return {
    bench: bench.map((id) => hitterNow(game, id)),
    gone: game.setup.teams[side].bench.length - bench.length,
    innings: game.setup.rules.innings,
    style,
  };
};
/** Who would bat for the batter who is up, if this manager had to say. */
const pinchHitterFor = (game: Game, style: ManagerStyle): PlayerId | null => {
  const batter = batterId(game);
  if (isOnMound(game, batting(game), batter)) return null;
  const pitcher = pitcherNow(game);
  const starter = pitcher.id === game.setup.teams[fielding(game)].startingPitcher;
  const team = { ...benchOf(game, style), starter };
  return pinchHitterBrain(game.now, hitterNow(game, batter), pitcher, team);
};

/** The base that a steal could be tried from now. */
const stealFrom = (game: Game, person: boolean): 1 | 2 | null => {
  const { now } = game;
  if (!styleOf(game, batting(game)) || now.outs < 2) return wantsStealAsked(now)?.from ?? null;
  // With two out a runner on second scores on most hits anyway, so a person isn't asked.
  const from = wantsStealAsked({ ...now, outs: 0 })?.from ?? null;
  return person && from === 2 ? null : from;
};

/** A kind of prompt, when it comes up, and what the computer says to it. */
interface Prompt<K extends ManagerKind> {
  side: "batting" | "fielding";
  /** Null when it doesn't come up. */
  context: (game: Game, person: boolean) => AskMap[K]["context"] | null;
  ifSilent: AskMap[K]["answer"];
  computer: (game: Game, context: AskMap[K]["context"]) => AskMap[K]["answer"];
  valid: (value: unknown, context: AskMap[K]["context"]) => boolean;
  apply: (
    work: Work,
    side: Side,
    value: AskMap[K]["answer"],
    context: AskMap[K]["context"],
  ) => void;
}

const oneOf =
  (...options: string[]) =>
  (value: unknown): boolean =>
    typeof value === "string" && options.includes(value);
const STYLES: Strategy[] = ["balanced", "aggressive", "patient", "contact", "power"];

const PROMPTS: { [K in ManagerKind]: Prompt<K> } = {
  shift: {
    side: "fielding",
    context: (game) => {
      const { now } = game;
      const { settings, shift } = now.teams[fielding(game)];
      return settings.shift && !shift && now.balls === 0 && now.strikes === 0
        ? { batter: batterId(game) }
        : null;
    },
    ifSilent: "normal",
    computer: () => "shift",
    valid: oneOf("shift", "normal"),
    apply: ({ game }, side, value) => {
      game.now.teams[side].shift = value === "shift";
    },
  },
  intentionalWalk: {
    side: "fielding",
    context: (game) =>
      game.now.teams[fielding(game)].settings.intentionalWalk && wantsWalkAsked(game.now)
        ? { batter: batterId(game) }
        : null,
    ifSilent: "pitch",
    computer: (game) => {
      const { batting: order, up } = game.now.teams[batting(game)];
      const next = hitterNow(game, order[(up + 1) % order.length]!);
      return walkBrain(game.now, hitterNow(game, batterId(game)), next, pitcherNow(game));
    },
    valid: oneOf("walk", "pitch"),
    apply: (work, _side, value) => {
      if (value !== "walk") return;
      const { game } = work;
      const ruling = awardFirst(game.now, batterId(game), pitcherNow(game).id, "intentionalWalk");
      go(work, { at: "dead", ruling, play: null, pitch: null });
    },
  },
  steal: {
    side: "batting",
    context: (game, person) => {
      const { settings } = game.now.teams[batting(game)];
      const from = settings.steal ? stealFrom(game, person) : null;
      // The computer never runs on top of its own bunt sign.
      if (!from || (!person && game.now.order === "bunt")) return null;
      const runner = game.now.bases[from - 1]!.id;
      const { stealAt, computerStealAt } = settings;
      const lineup = lineupOf(game);
      const { speed } = playerOf(game.setup, batting(game), runner).ratings;
      const lightBat = isLightBat(hitterNow(game, batterId(game)), lineup, pitcherNow(game));
      const style = styleOf(game, batting(game));
      const thinksOf = Math.min(stealAt, computerStealAt);
      const least = person
        ? // With two out it comes up a lot, so only a good chance is worth stopping the game for.
          stealAt + (game.now.outs === 2 ? 0.06 : 0)
        : style
          ? styledStealNeeds(game.now, thinksOf, {
              ...{ from, lightBat, lineup, style },
              runner: playerOf(game.setup, batting(game), runner),
            })
          : stealNeeds(game.now, thinksOf, {
              lightBat,
              quickest: lineup.every((other) => other.ratings.speed <= speed),
            });
      if (least >= 1) return null;
      const chance = stealChance(game, runner);
      const isPitch = style ? isPitchForStyle : isPitchToRunOn;
      if (person ? chance < least : !isPitch(game.now, chance - least)) return null;
      return { runner, to: from === 1 ? 2 : 3, chance };
    },
    ifSilent: "hold",
    computer: () => "go",
    valid: oneOf("go", "hold"),
    apply: ({ game }, _side, value, { runner }) => {
      if (value === "go") game.now.going = runner;
    },
  },
  pinchHitter: {
    side: "batting",
    context: (game, person) => {
      const { now, setup } = game;
      const side = batting(game);
      const team = now.teams[side];
      if (!team.settings.pinchHitter) return null;
      const batter = batterId(game);
      const bench = team.bench.map((id) => hitterNow(game, id));
      const pitcher = pitcherNow(game);
      const style = styleOf(game, side);
      if (!style)
        return wantsPinchHitterAsked(now) ? { batter, bench: rankBench(bench, pitcher) } : null;
      if (now.balls + now.strikes > 0) return null;
      // Even a manager who likes his regulars would send someone up now: worth asking a person.
      if (!pinchHitterFor(game, person ? { ...style, bench: -1 } : style)) return null;
      const { innings } = setup.rules;
      const ranked = rankPinchHitters(now, hitterNow(game, batter), pitcher, { bench, innings });
      return { batter, bench: ranked.map(({ id }) => id) };
    },
    ifSilent: "stay",
    computer: (game, { batter, bench }) => {
      const best = bench[0];
      if (best === undefined) return "stay";
      // With a style, the prompt comes up only when somebody is to be sent.
      if (styleOf(game, batting(game))) return { send: best };
      const [on, off] = [best, batter].map((id) => hitterNow(game, id));
      return isWorthABat(game.now) && isBetterBat(on!, off!, pitcherNow(game))
        ? { send: best }
        : "stay";
    },
    valid: (value, { bench }) => {
      if (value === "stay") return true;
      if (value === null || typeof value !== "object") return false;
      const style = "style" in value ? value.style : undefined;
      const styled = STYLES.includes(style as Strategy);
      if ("send" in value)
        return bench.includes(value.send as PlayerId) && (style === undefined || styled);
      return styled;
    },
    apply: (work, side, value, { batter }) => {
      if (value === "stay") return;
      if ("send" in value)
        bringIn(
          work,
          side,
          batter,
          value.send,
          isHeld(work.game, manager(side)) ? "person" : "computer",
        );
      // After the change, which clears whatever was meant for the batter who left.
      if (value.style) work.game.now.style = value.style;
    },
  },
  bunt: {
    side: "batting",
    context: (game) =>
      // Not while the runner is already going.
      !game.now.going && game.now.teams[batting(game)].settings.bunt && wantsBuntAsked(game.now)
        ? { batter: batterId(game) }
        : null,
    ifSilent: "swingAway",
    computer: (game) => {
      const { turns } = game.now.teams[batting(game)];
      // Nobody is sent up from the bench to bunt.
      const { bench } = game.setup.teams[batting(game)];
      if (bench.includes(batterId(game)) && !turns[batterId(game)]) return "swingAway";
      return buntBrain(game.now, hitterNow(game, batterId(game)), lineupOf(game), pitcherNow(game));
    },
    valid: oneOf("bunt", "swingAway"),
    apply: ({ game }, _side, value) => {
      if (value === "bunt") game.now.order = "bunt";
    },
  },
  count30: {
    side: "batting",
    context: ({ now }) =>
      now.balls === 3 && now.strikes === 0
        ? { batter: now.teams[now.batting].batting[now.teams[now.batting].up]! }
        : null,
    ifSilent: "noOrder",
    computer: () => "take",
    valid: oneOf("take", "swing", "noOrder"),
    apply: ({ game }, _side, value) => {
      if (value !== "noOrder") game.now.order = value;
    },
  },
  count02: {
    side: "batting",
    context: ({ now }) =>
      now.balls === 0 && now.strikes === 2
        ? { batter: now.teams[now.batting].batting[now.teams[now.batting].up]! }
        : null,
    ifSilent: "normal",
    computer: () => "protect",
    valid: oneOf("protect", "normal"),
    apply: ({ game }, _side, value) => {
      if (value === "protect") game.now.order = "protect";
    },
  },
};
/** Which prompt comes first when several apply. */
const ORDER: ManagerKind[] = [
  "shift",
  "intentionalWalk",
  "steal",
  "pinchHitter",
  "bunt",
  "count30",
  "count02",
];

const settle = <K extends ManagerKind>(
  work: Work,
  kind: K,
  side: Side,
  value: AskMap[K]["answer"],
  context: AskMap[K]["context"],
  by: DecidedBy,
): void => {
  const chance = "chance" in context ? context.chance : null;
  emit(work, { type: "decided", seat: manager(side), kind, by, value, chance });
  // Nobody answered: that is no order, so whatever was ordered before still stands.
  if (by === "person" || by === "computer") PROMPTS[kind].apply(work, side, value, context);
};

/** Puts one kind of prompt to its manager. True when the game has to stop here for now. */
const consider = <K extends ManagerKind>(work: Work, kind: K): boolean => {
  const { game } = work;
  const { asked } = game.now;
  const prompt: Prompt<K> = PROMPTS[kind];
  const side = prompt.side === "batting" ? batting(game) : fielding(game);
  const person = isHeld(game, manager(side));
  if (asked.includes(markOf(kind))) return false;
  if (kind === "steal" && asked.includes(NO_STEAL)) return false;
  if (person && prompt.side === "batting")
    if (asked.includes(ONCE_A_BATTER) || asked.includes(AFTER_WALK)) return false;
  const context = prompt.context(game, person);
  if (!context) {
    // A person is asked before the first pitch or not at all. The computer waits for its pitch.
    if (person && kind === "steal" && stealFrom(game, person)) asked.push(NO_STEAL);
    return false;
  }
  asked.push(markOf(kind));
  if (person) {
    const question = {
      id: `q${game.nextEvent}`,
      kind,
      seat: manager(side),
      context,
      ifSilent: prompt.ifSilent,
    } as Question;
    game.open = question;
    emit(work, { type: "asked", question });
    return true;
  }
  const value = prompt.computer(game, context);
  if (value !== prompt.ifSilent) settle(work, kind, side, value, context, "computer");
  return game.phase.at !== "between";
};

/** Everything both managers can be asked before this pitch. True when the game stops here. */
export const askManagers = (work: Work): boolean => ORDER.some((kind) => consider(work, kind));

const relieverFor = (game: Game, side: Side): PlayerId | null => {
  const { now, setup } = game;
  const pitcher = pitcherNow(game);
  const bullpen = now.teams[side].bullpen.map((id) => playerOf(setup, side, id));
  const starter = pitcher.id === setup.teams[side].startingPitcher;
  const { innings } = setup.rules;
  const style = styleOf(game, side);
  if (!style) return hookBrain(now, side, pitcher, bullpen, batterNow(game), { starter, innings });
  const fresh = now.asked.includes(FRESH_HALF);
  return styledHook(now, side, pitcher, bullpen, batterNow(game), {
    ...{ starter, fresh, innings, style },
  });
};

/** What the computer does for its own teams whenever a new batter comes up. */
export const newBatter = (work: Work): void => {
  const { game } = work;
  const { now, setup } = game;
  if (now.asked.includes("met")) return;
  now.asked.push("met");
  const [off, def] = [batting(game), fielding(game)];
  if (!isHeld(game, manager(off))) {
    const value = strategyBrain(now, off);
    if (value !== now.teams[off].strategy) emit(work, { type: "strategy", side: off, value });
    now.teams[off].strategy = value;
  }
  if (!isHeld(game, manager(def))) {
    const on = relieverFor(game, def);
    if (on) changePitcher(work, def, on, "computer");
  }
  const style = styleOf(game, off);
  if (!style || isHeld(game, manager(off)) || !now.teams[off].settings.pinchHitter) return;
  const [first, second] = now.bases.map((runner) =>
    runner && !isOnMound(game, off, runner.id) ? hitterNow(game, runner.id) : null,
  ) as [Player | null, Player | null];
  const swap = pinchRunnerBrain(now, [first, second], benchOf(game, style));
  if (swap) bringIn(work, off, swap.out, swap.on, "computer");
};

const isNumber = (value: unknown): boolean => typeof value === "number" && Number.isFinite(value);
const isSpot = (value: unknown): boolean =>
  value !== null &&
  typeof value === "object" &&
  "x" in value &&
  "y" in value &&
  isNumber(value.x) &&
  isNumber(value.y);

const isValid = (question: Question, value: unknown): boolean => {
  if (question.kind === "pitch" || question.kind === "swing") {
    if (value === null || typeof value !== "object") return false;
    if (question.kind === "pitch")
      return (
        "kind" in value &&
        oneOf(...question.context.kinds)(value.kind) &&
        "target" in value &&
        isSpot(value.target)
      );
    if (!("swing" in value)) return false;
    if (value.swing === "bunt") return true;
    return (
      value.swing === false ||
      (value.swing === true &&
        "at" in value &&
        isNumber(value.at) &&
        "aim" in value &&
        isSpot(value.aim))
    );
  }
  const prompt = PROMPTS[question.kind] as Prompt<ManagerKind>;
  return prompt.valid(value, question.context as never);
};

/** Takes the answer to the open question. A player's own answer is kept for the next step. */
export const takeAnswer = (work: Work, answer: Answer): void => {
  const { game } = work;
  const { open } = game;
  if (!open || open.id !== answer.question) {
    emit(work, { type: "refused", reason: "noSuchQuestion", order: null });
    return;
  }
  const value = answer.by === "person" ? answer.value : open.ifSilent;
  if (!isValid(open, value)) {
    emit(work, { type: "refused", reason: "notAnOption", order: null });
    return;
  }
  game.open = null;
  if (open.kind === "pitch" || open.kind === "swing") {
    emit(work, {
      type: "decided",
      seat: open.seat,
      kind: open.kind,
      by: answer.by,
      value,
      chance: null,
    });
    game.chosen = value as PitchPlan | SwingAnswer;
    return;
  }
  if (PROMPTS[open.kind].side === "batting") game.now.asked.push(ONCE_A_BATTER);
  settle(work, open.kind, open.seat.side, value as never, open.context as never, answer.by);
};
