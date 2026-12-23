import {
  type Advance,
  advance,
  type Answer,
  battedPath,
  type ClosedHalf,
  createGame,
  type EventOf,
  type Game,
  type GameEvent,
  keepUp,
  type Order,
  type Running,
  type Situation,
  startRunning,
} from "@blipit/engine";
import type { GameAction, State } from "@feat/gameplay/context/gameStateTypes";
import type {
  ManagerChoices,
  NewEngine,
  NewGameStep,
  PitchNote,
} from "@feat/gameplay/context/newEngine";
import type { Strategy } from "@feat/gameplay/context/playerTypes";
import type { RecordedStep } from "@feat/gameplay/context/playEvents";
import { withPlayLines } from "@feat/gameplay/context/playLines";
import { appLog } from "@shared/utils/logger";

import { carryOverGame } from "./carryOverSaves";
import { ordersFor } from "./choices";
import { recordChange, recordPlay } from "./history";
import { beginKeeping, openStored } from "./keeper";
import {
  changeLine,
  computerLine,
  endLines,
  halfLines,
  playLines,
  shiftLine,
  styleLine,
} from "./lines";
import { withNineSpots } from "./lineups";
import { type NextSwing, nextSwing, pitchNote } from "./pitchNotes";
import type { Play } from "./play";
import { changeEvent, pitchEvents, shiftEvent } from "./playEvents";
import { decisionFor, percent, replyTo } from "./prompts";
import type { Session } from "./sessionType";
import { setupFrom, type Side } from "./teams";
import { show } from "./view";

/**
 * The open question for the screens. One that is asked again word for word keeps its identity, so
 * that changing another player doesn't start its countdown over.
 */
const withDecision = (view: State, { open }: Game, shown: State["pendingDecision"]): State => {
  const asked = open && decisionFor(view, open);
  const same = asked && shown && JSON.stringify(asked) === JSON.stringify(shown);
  return { ...view, pendingDecision: same ? shown : asked };
};

/** Enough for the 3D picture, which shows a pitch some time after it was played. */
const NOTES_KEPT = 20;

/** These happen on the next pitch, which follows as soon as the answer is stored. */
const PLAYS_ON = ["go", "bunt", "walk"];

type Decided = EventOf<"decided">;

/** One entry of the decision log, in the form that today's games keep it. */
const decisionEntry = ({ kind, by, value, chance }: Decided, now: Situation): string => {
  if (by === "skip") return "skip";
  if (by === "timeout") return "skip:timeout";
  switch (kind) {
    case "shift":
      return `shift:${value === "shift" ? "on" : "off"}`;
    case "pinchHitter": {
      if (value === "stay") return "skip";
      const { send, style } = value as { send?: string; style?: Strategy };
      return `pinch:${style ?? send}`;
    }
    case "steal": {
      if (value === "hold") return "skip";
      const base = now.bases.findIndex((runner) => runner?.id === now.going);
      return `steal:${base}:${percent(chance ?? 0)}`;
    }
    case "bunt":
      return value === "bunt" ? "bunt" : "skip";
    case "intentionalWalk":
      return value === "walk" ? "ibb" : "skip";
    default:
      return String(value);
  }
};

/** Today's game says nothing on screen about a move that can't be made, so this doesn't either. */
const refuse = (reason: string, move: unknown): void =>
  appLog.warn(`Not possible on the new engine (${reason}):`, move);

const accepted = ({ events }: Advance): boolean => {
  const refusal = events.find((e) => e.type === "refused");
  if (refusal) refuse(refusal.reason, refusal.order);
  return !refusal;
};

const STEPS = new Set(["fielded", "misplayed", "missed", "threw", "touched", "out", "ballOver"]);
const isStep = (e: GameEvent): e is RecordedStep => STEPS.has(e.type);

/** Plays a game on and keeps the screens' state, the play-by-play and the events in step. */
class Teller {
  private running: Running;
  private view: State;
  private readonly lines: string[] = [];
  private readonly events: NewGameStep["events"] = [];
  /** Why the computer did something. Told after what it did. */
  private reasons: string[] = [];
  /** Lines about a pinch hitter that follow the one with the names. */
  private afterChange: string[] = [];
  /** Sent up by an answer that is in the decision log already. */
  private sent: string | null = null;
  private told = false;
  private notes: readonly PitchNote[];
  private swing: NextSwing | null = null;
  private closed: readonly ClosedHalf[];
  private answered: Session["answered"];

  constructor(private readonly from: Session) {
    this.running = from.running;
    this.view = from.view;
    this.notes = from.notes;
    this.closed = from.closed;
    this.answered = from.answered;
  }

  get game(): Game {
    return this.running.game;
  }

  /** What was moved so far. Nothing at all when nothing was. */
  finish(): NewGameStep {
    if (!this.told) return { game: this.from, lines: [], events: [] };
    const { running, view, closed, notes, answered } = this;
    const game: Session = { running, view, closed, notes, ...(answered && { answered }) };
    return { game, lines: this.lines, events: this.events };
  }

  /** Until the next pitch is over or a manager has to decide something. */
  playOn(): void {
    this.answered = undefined;
    if (this.game.open) return;
    if (this.game.phase.at === "between") this.tell(advance(this.game, { until: "phase" }));
    if (this.game.open || this.game.phase.at === "final") return;
    this.swing = nextSwing(this.game);
    this.tell(advance(this.game, { until: "pitch" }));
  }

  answer(answer: Answer): void {
    const result = advance(this.game, { answer, until: "now" });
    if (!accepted(result)) return;
    const playsOn = "value" in answer && PLAYS_ON.includes(answer.value as string);
    this.answered = playsOn ? "play" : "wait";
    this.tell(result);
  }

  /** Lets the game go on after an answer, unless it has already. */
  goOn(): void {
    if (this.answered === "play") return this.playOn();
    if (!this.answered) return;
    this.answered = undefined;
    this.told = true;
  }

  /** Gives orders. If the engine can't take one, nothing changes. */
  order(orders: Order[]): void {
    if (orders.length === 0) return;
    const wasAsked = this.game.open !== null;
    const result = advance(this.game, { orders, until: "now" });
    if (!accepted(result)) return;
    // Someone else is up or on base now: whatever was asked is worked out for them at once.
    const again = wasAsked && !result.game.open ? advance(result.game, { until: "phase" }) : null;
    this.tell(
      again?.game.open ? { game: again.game, events: [...result.events, ...again.events] } : result,
    );
  }

  private tell(result: Advance): void {
    this.told = true;
    const shown = this.view.pendingDecision;
    const signs = this.signs();
    const play: Omit<Play, "over" | "bunt" | "path"> = {
      ...{ pitch: null, call: null, swing: null, misplayed: [], steps: [] },
      ...signs,
    };
    let over: Play["over"] | null = null;
    const ending: string[] = [];
    for (const e of result.events) {
      if (isStep(e)) play.steps.push(e);
      if (e.type === "decided") this.decided(e, result.game.now);
      else if (e.type === "changed") this.changed(e, result.game.now);
      else if (e.type === "pitch") play.pitch = e;
      else if (e.type === "swing") play.swing = e;
      else if (e.type === "call") play.call = e.call;
      else if (e.type === "misplayed") play.misplayed.push(e);
      else if (e.type === "playOver") over = e;
      else if (e.type === "halfStart") ending.push(...halfLines(e, this.view));
      else if (e.type === "gameEnd") ending.push(...endLines(e, this.view));
    }
    const before = this.view;
    this.running = keepUp(this.running, result);
    this.closed = [...this.closed, ...this.running.closed];
    if (!over) {
      this.view = withDecision(show(before, this.running), this.game, shown);
      return;
    }
    const pulledBack = ["ball", "calledStrike", "hitBatter"].includes(play.call ?? "");
    const path = over.launch && battedPath(over.launch, 0, this.game.setup.weather);
    const whole: Play = { ...play, bunt: play.squared && !pulledBack, over, path };
    this.view = withDecision(show(recordPlay(before, whole), this.running), this.game, shown);
    this.lines.push(...playLines(whole, before), ...this.reasons, ...ending);
    this.reasons = [];
    const note = pitchNote(whole, before, this.swing);
    if (note) this.notes = [...this.notes, note].slice(-NOTES_KEPT);
    this.swing = null;
    this.happened(...pitchEvents(whole, before, this.view));
  }

  /** Tells the picture what led to the present view, and writes it into the play-by-play. */
  private happened(...events: NewGameStep["events"]): void {
    const told = withPlayLines(this.view, events);
    this.view = told.game;
    this.events.push(...told.events);
  }

  /** What the next pitch was ordered to be. The engine forgets it once the play is over. */
  private signs(): Pick<Play, "goingFrom" | "squared"> {
    const { order, going, bases } = this.game.now;
    const from = going === null ? -1 : bases.findIndex((runner) => runner?.id === going);
    return { squared: order === "bunt", goingFrom: from < 0 ? null : (from as 0 | 1) };
  }

  private decided(e: Decided, now: Situation): void {
    const { kind, by, value, seat } = e;
    const { view } = this;
    const who = by === "computer" ? ":computer" : "";
    const entry = `${view.pitchKey}:${decisionEntry(e, now)}${who}`;
    this.view = { ...view, decisionLog: [...view.decisionLog, entry] };
    if (by === "skip" || by === "timeout") return;
    if (kind === "shift" && value === "shift") {
      this.lines.push(shiftLine(view, seat.side));
      const before = this.view;
      const { fielderSpots: _, ...open } = before;
      this.view = { ...open, defensiveShift: true };
      this.events.push(shiftEvent(before, this.view));
      return;
    }
    const why = by === "computer" ? computerLine(e, view) : null;
    if (kind === "pinchHitter" && value !== "stay") {
      const { send, style } = value as { send?: string; style?: Strategy };
      const line = styleLine(view, seat.side, style ?? now.teams[seat.side].strategy, !!send);
      // The new batter is named first, by the change that comes next.
      this.sent = send ?? null;
      if (send) this.afterChange = [...(style || why ? [line] : []), ...(why ? [why] : [])];
      else this.lines.push(line);
      return;
    }
    if (why) this.reasons.push(why);
  }

  private changed(e: EventOf<"changed">, now: Situation): void {
    const before = this.view;
    const entry = `${before.pitchKey}:sub:${e.as}:${e.out}:${e.in}`;
    const by = e.by === "computer" ? ":computer" : "";
    const logged = this.sent === e.in;
    this.sent = null;
    this.view = {
      ...recordChange(before, e),
      decisionLog: logged ? before.decisionLog : [...before.decisionLog, `${entry}${by}`],
    };
    this.lines.push(
      changeLine(e, before, now.teams[e.side].settings.quickHook),
      ...this.afterChange,
    );
    this.afterChange = [];
    this.happened(changeEvent(e, before, this.view));
  }
}

interface Substitution {
  teamIdx: Side;
  kind: "batter" | "pitcher";
  lineupIdx?: number;
  benchPlayerId?: string;
  pitcherIdx?: number;
  strategy?: Strategy;
  runnerId?: string;
}

const substitute = (teller: Teller, { view }: Session, change: Substitution): void => {
  const { teamIdx: side, kind, lineupIdx = -1, benchPlayerId, pitcherIdx = -1, runnerId } = change;
  if (kind === "pitcher") {
    const pitcher = view.rosterPitchers[side][pitcherIdx];
    if (!pitcher) return refuse("no such pitcher", change);
    teller.order([{ do: "changePitcher", side, in: pitcher }]);
    return;
  }
  const out = view.lineupOrder[side][lineupIdx];
  if (!out || !benchPlayerId) return refuse("no such player", change);
  // Meant for a runner who is no longer there.
  if (runnerId && (runnerId !== out || view.atBat !== side || !view.baseRunnerIds.includes(out)))
    return refuse("the runner is gone", change);
  const { open } = teller.game;
  if (open?.kind === "pinchHitter" && open.seat.side === side && open.context.batter === out) {
    if (!open.context.bench.includes(benchPlayerId)) return refuse("not on the bench", change);
    // The prompt sends a hitter up for contact; the lineup panel leaves the style alone.
    const style = "strategy" in change ? {} : { style: "contact" as const };
    teller.answer({ question: open.id, by: "person", value: { send: benchPlayerId, ...style } });
    return;
  }
  teller.order([{ do: "substitute", side, out, in: benchPlayerId }]);
};

const act = (session: Session, action: GameAction): NewGameStep => {
  // One that was over when it was opened has nothing left to play.
  if (session.view.gameOver) return { game: session, lines: [], events: [] };
  const teller = new Teller(session);
  const { open, phase } = teller.game;
  if (phase.at === "final") return teller.finish();
  if (action.type === "new_engine_pitch" || action.type === "new_engine_choices") {
    teller.order(ordersFor(teller.game, action.payload as ManagerChoices));
    // An answer has to be stored before anything that follows from it shows.
    if (action.type === "new_engine_pitch" && !session.answered) teller.playOn();
  } else if (action.type === "new_engine_go_on") {
    teller.goOn();
  } else if (action.type === "make_substitution") {
    substitute(teller, session, action.payload as Substitution);
  } else if (open) {
    const reply = replyTo(open, action);
    if (reply === "skip" || reply === "timeout") teller.answer({ question: open.id, by: reply });
    else if (reply) teller.answer({ question: open.id, by: "person", value: reply.value });
  }
  return teller.finish();
};

const start = (teams: State, seed: number): Session => {
  const state = withNineSpots(teams);
  const running = startRunning(createGame(setupFrom(state, seed)));
  return { running, view: show(state, running), closed: [], notes: [] };
};

export const newEngine: NewEngine = {
  start,
  act: (game, action) => act(game as Session, action),
  begin: beginKeeping,
  open: openStored,
  carryOver: carryOverGame,
};
