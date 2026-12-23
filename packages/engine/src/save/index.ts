import { openBook, writeBook } from "../book";
import type {
  Advance,
  Book,
  Game,
  GameEvent,
  ManagerSettings,
  Phase,
  PitchFlight,
  PlayerId,
  Question,
  Setup,
  Side,
  SwingAnswer,
  TeamNow,
} from "../contract";
import { kindsOf, PITCH_KINDS, playerOf, sheetProblem } from "../people";
import { isUmpire } from "../physics";
import { ENGINE_VERSION } from "../steps";

/**
 * Layout of a saved game. Goes up when a field changes meaning, or can hold something that an older
 * app doesn't know. 2: seven kinds of pitches, and the question for one lists the pitcher's own.
 */
export const SAVE_FORMAT = 2;

/** A half inning that is over, with everything that happened in it. */
export interface ClosedHalf {
  inning: number;
  batting: Side;
  events: GameEvent[];
}

/** A game with its box score and the events of the half inning being played. */
export interface Running {
  game: Game;
  book: Book;
  current: GameEvent[];
  /** Half innings that ended in the last `keepUp`, for the app to file away. */
  closed: ClosedHalf[];
}

/** One whole game as plain data, small enough to be written after every pitch. */
export interface SavedGame {
  format: number;
  /** Engine version that began it. */
  engine: string;
  setup: Setup;
  /** Where the game stands. Null once it is over. */
  snapshot: Omit<Game, "setup"> | null;
  current: GameEvent[];
  book: Book;
}

/** What a finished game leaves for a season: who pitched, and how much. */
export interface Workload {
  side: 0 | 1;
  pitcher: PlayerId;
  pitches: number;
  outs: number;
  started: boolean;
}

export const startRunning = (game: Game): Running => ({
  game,
  book: openBook(game.setup),
  current: [],
  closed: [],
});

/** Tracks are only for the picture and far bigger than the rest, so they are never saved. */
const withoutTrack = (e: GameEvent): GameEvent =>
  e.type === "playOver" && e.track ? { ...e, track: null } : e;

/**
 * Adds what `advance` returned. Only the half inning in progress stays in `current`. Adding the
 * same result twice does nothing the second time.
 */
export const keepUp = (running: Running, { game, events }: Advance): Running => {
  const closed: ClosedHalf[] = [];
  let current = [...running.current];
  for (const e of events) {
    if (e.n < running.book.next) continue;
    // The end of the game belongs to the half inning that ended it.
    if (e.type === "gameEnd" && closed.length > 0) closed[closed.length - 1]!.events.push(e);
    else current.push(e);
    if (e.type !== "halfEnd") continue;
    const { inning, batting } = e;
    closed.push({ inning, batting, events: current.map(withoutTrack) });
    current = [];
  }
  return { game, book: writeBook(running.book, events), current, closed };
};

export const saveGame = ({ game, book, current }: Running): SavedGame => {
  const { setup, ...now } = game;
  const { phase } = now;
  const snapshot = {
    ...now,
    phase:
      phase.at === "live" && phase.play.track
        ? { ...phase, play: { ...phase.play, track: { ...phase.play.track, rows: [] } } }
        : phase.at === "dead" && phase.play?.track
          ? { ...phase, play: { ...phase.play, track: null } }
          : phase,
  };
  return {
    format: SAVE_FORMAT,
    engine: game.engine,
    setup,
    snapshot: phase.at === "final" ? null : snapshot,
    current: current.map(withoutTrack),
    book,
  };
};

export type Opened =
  | { ok: true; running: Running }
  | { ok: false; why: "newer" | "finished" | "damaged" };

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const isSpot = (spot: unknown): boolean =>
  isObject(spot) && Number.isFinite(spot.x) && Number.isFinite(spot.y);

const isCount = (value: number, most: number): boolean =>
  Number.isInteger(value) && value >= 0 && value <= most;

const KINDS: readonly unknown[] = PITCH_KINDS;
const STYLES: unknown[] = ["balanced", "aggressive", "patient", "contact", "power"];

const isWholeTeam = (team: TeamNow): boolean =>
  team.batting.length === 9 &&
  isCount(team.up, 8) &&
  STYLES.includes(team.strategy) &&
  [team.bench, team.bullpen, team.used].every(Array.isArray) &&
  [team.pitches, team.battersFaced, team.allowed].every(Number.isFinite) &&
  [team.fielders, team.turns, team.settings].every(isObject);

const isFlight = ({ kind, speed, arrives, spot, seen }: PitchFlight): boolean =>
  KINDS.includes(kind) &&
  [speed, arrives].every((value) => Number.isFinite(value) && value > 0) &&
  isSpot(spot) &&
  isSpot(seen);

const isSwing = (swing: SwingAnswer): boolean =>
  swing.swing === false ||
  swing.swing === "bunt" ||
  (swing.swing === true && Number.isFinite(swing.at) && isSpot(swing.aim));

const isWholePhase = (phase: Phase): boolean => {
  switch (phase.at) {
    case "between":
    case "set":
      return true;
    case "delivery":
      return KINDS.includes(phase.plan.kind) && isSpot(phase.plan.target);
    case "flight":
      return isFlight(phase.flight);
    case "plate":
      return isFlight(phase.flight) && isSwing(phase.swing);
    case "live": {
      const { ball, fielders, runners, control, intents, tick } = phase.play;
      const path = ball.mode === "held" ? null : ball.path;
      return (
        [ball, control, intents, phase.pitch].every(isObject) &&
        fielders.length === 9 &&
        fielders.every((f) =>
          [f.x, f.z, f.vx, f.vz, f.speed, f.arm, f.ran, f.busyUntil].every(Number.isFinite),
        ) &&
        runners.every((r) =>
          [r.along, r.pace, r.speed, r.from, r.touched, r.starts].every(Number.isFinite),
        ) &&
        (path === null ||
          ([path.startTick, path.lands].every(Number.isFinite) && Array.isArray(path.points))) &&
        Number.isFinite(tick)
      );
    }
    case "dead":
      return (
        phase.ruling.bases.length === 3 &&
        Array.isArray(phase.ruling.outs) &&
        isCount(phase.ruling.count.balls, 3) &&
        isCount(phase.ruling.count.strikes, 2)
      );
    default:
      return false;
  }
};

/** Has everything a game needs to go on. Throws, or says no, when something is missing. */
const isWhole = ({ setup, snapshot, book, current }: SavedGame): boolean => {
  const { now, phase, chosen, nextEvent, held, waiting } = snapshot!;
  return (
    setup.teams.length === 2 &&
    setup.teams.every((sheet) => sheetProblem(sheet) === null) &&
    [setup.seed, setup.rules.innings, now.inning, now.pitchNo].every(Number.isFinite) &&
    now.teams.length === 2 &&
    now.teams.every(isWholeTeam) &&
    now.bases.length === 3 &&
    now.bases.every((r) => r === null || typeof r.id === "string") &&
    isCount(now.outs, 3) &&
    isCount(now.balls, 3) &&
    isCount(now.strikes, 2) &&
    now.thrown.every((pitch) => KINDS.includes(pitch.kind) && isSpot(pitch.spot)) &&
    (now.style === null || STYLES.includes(now.style)) &&
    (!setup.umpires || isUmpire(setup.umpires.plate)) &&
    now.score.every(Number.isFinite) &&
    isWholePhase(phase) &&
    (chosen === null || isObject(chosen)) &&
    [held, waiting, now.asked, now.thrown, current, book.plays, book.decisions].every(
      Array.isArray,
    ) &&
    book.teams.every((team) => Array.isArray(team.mound) && isObject(team.batters)) &&
    // The book and the game are saved together, so they must have counted the same events.
    Number.isInteger(nextEvent) &&
    book.next === nextEvent
  );
};

/** In layout 1 a person who had to choose a pitch wasn't told which ones the pitcher throws. */
const withKinds = (setup: Setup, open: Question | null): Question | null => {
  if (open?.kind !== "pitch" || Array.isArray(open.context.kinds)) return open;
  const pitcher = open.seat.role === "player" ? open.seat.id : "";
  const kinds = kindsOf(playerOf(setup, open.seat.side, pitcher));
  return {
    ...open,
    context: { ...open.context, kinds },
    ifSilent: { ...open.ifSilent, kind: kinds[0]! },
  };
};

/**
 * Up to engine version 3 a manager could put on a shift, which the rules have forbidden since
 * 2023. Such a game goes on without it, and a question or an order about it is taken back.
 */
type Snapshot = NonNullable<SavedGame["snapshot"]>;
const withoutShift = (snapshot: Snapshot): Snapshot => {
  const isAboutShift = (snapshot.open?.kind as string | undefined) === "shift";
  const teams = snapshot.now.teams.map((team) => {
    const { shift: _on, ...rest } = team as TeamNow & { shift?: boolean };
    const { shift: _allowed, ...settings } = team.settings as ManagerSettings & { shift?: boolean };
    return { ...rest, settings };
  }) as Snapshot["now"]["teams"];
  const asked = snapshot.now.asked.filter((mark) => mark !== "half:shift");
  return {
    ...snapshot,
    now: { ...snapshot.now, teams, asked },
    open: isAboutShift ? null : snapshot.open,
    waiting: snapshot.waiting.filter((order) => (order.do as string) !== "shift"),
  };
};

/**
 * Opens a saved game to play on. Never throws: a file from a newer app, a finished game and a
 * broken one each say so. A game from an older engine goes on under this one, and says so.
 */
export const openSaved = (saved: unknown): Opened => {
  const damaged = { ok: false, why: "damaged" } as const;
  if (!isObject(saved) || !Number.isInteger(saved.format)) return damaged;
  if ((saved.format as number) > SAVE_FORMAT) return { ok: false, why: "newer" };
  if ((saved.format as number) < 1) return damaged;
  const whole = saved as unknown as SavedGame;
  if (whole.snapshot === null && isObject(whole.book)) return { ok: false, why: "finished" };
  try {
    if (!isWhole(whole)) return damaged;
  } catch {
    return damaged;
  }
  const { setup, snapshot, book, current } = whole;
  const versions = [snapshot!.engine, ...snapshot!.continuedBy];
  const continuedBy =
    versions[versions.length - 1] === ENGINE_VERSION
      ? snapshot!.continuedBy
      : [...snapshot!.continuedBy, ENGINE_VERSION];
  const legal = withoutShift(snapshot!);
  const open = withKinds(setup, legal.open);
  const game: Game = { ...legal, continuedBy, setup, open };
  return { ok: true, running: { game, book, current, closed: [] } };
};

export const workloads = (book: Book): Workload[] =>
  ([0, 1] as const).flatMap((side) =>
    book.teams[side].mound.map((pitcher, i) => {
      const { pitches, outs } = book.teams[side].pitchers[pitcher]!;
      return { side, pitcher, pitches, outs, started: i === 0 };
    }),
  );
