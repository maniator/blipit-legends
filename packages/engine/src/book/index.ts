import type {
  BatterLine,
  Book,
  DecisionNote,
  EventOf,
  FielderLine,
  GameEvent,
  PitcherLine,
  PlayerId,
  Setup,
  Side,
  TeamBook,
  TeamSheet,
} from "../contract";

const batterLine = (): BatterLine => ({
  pa: 0,
  ab: 0,
  r: 0,
  h: 0,
  doubles: 0,
  triples: 0,
  hr: 0,
  rbi: 0,
  bb: 0,
  ibb: 0,
  hbp: 0,
  so: 0,
  sb: 0,
  cs: 0,
  sf: 0,
  sh: 0,
});
const pitcherLine = (cameInWith: number, inherited: number): PitcherLine => ({
  outs: 0,
  bf: 0,
  pitches: 0,
  strikes: 0,
  h: 0,
  r: 0,
  er: 0,
  hr: 0,
  bb: 0,
  ibb: 0,
  hbp: 0,
  so: 0,
  inherited,
  inheritedScored: 0,
  cameInWith,
  lostLead: false,
  decision: null,
});
const fielderLine = (): FielderLine => ({ putouts: 0, assists: 0, errors: 0 });

const teamBook = (sheet: TeamSheet): TeamBook => ({
  line: [],
  runs: 0,
  hits: 0,
  errors: 0,
  leftOnBase: 0,
  order: sheet.lineup.map((entry) => [entry.id]),
  mound: [],
  batters: {},
  pitchers: {},
  fielders: {},
});

export const openBook = (setup: Setup): Book => ({
  next: 0,
  teams: [teamBook(setup.teams[0]), teamBook(setup.teams[1])],
  innings: 0,
  over: false,
  walkOff: false,
  plays: [],
  decisions: [],
  now: { inning: 0, batting: 0, fresh: true, onBase: [], left: 0, toWin: null, toLose: null },
});

const last = <T>(list: readonly T[]): T | undefined => list[list.length - 1];
const other = (side: Side): Side => (side === 0 ? 1 : 0);
const lead = (book: Book, side: Side) => book.teams[side].runs - book.teams[other(side)].runs;

/** Whoever throws a pitch, or gives a walk without one, has pitched in the game. */
const onMound = (book: Book, side: Side, id: PlayerId): PitcherLine => {
  const team = book.teams[side];
  if (last(team.mound) !== id) team.mound.push(id);
  // The runner who starts an extra inning on second belongs to whoever throws its first pitch.
  const inherited = book.now.fresh ? 0 : book.now.onBase.length;
  book.now.fresh = false;
  return (team.pitchers[id] ??= pitcherLine(lead(book, side), inherited));
};

const writePlay = (book: Book, e: EventOf<"playOver">): void => {
  const { ruling, batting } = e;
  const off = book.teams[batting];
  const def = book.teams[other(batting)];
  const batterOf = (id: PlayerId) => (off.batters[id] ??= batterLine());
  const fielderOf = (id: PlayerId) => (def.fielders[id] ??= fielderLine());
  const pitcher = onMound(book, other(batting), e.pitcher);
  const { batter: result } = ruling;

  if (result !== null) {
    const line = batterOf(e.batter);
    line.pa++;
    pitcher.bf++;
    line.rbi += ruling.runs.filter((run) => run.battedIn).length;
    if (result === "walk" || result === "intentionalWalk") {
      line.bb++;
      pitcher.bb++;
      if (result === "intentionalWalk") {
        line.ibb++;
        pitcher.ibb++;
      }
    } else if (result === "hitByPitch") {
      line.hbp++;
      pitcher.hbp++;
    } else if (result === "sacrificeFly") line.sf++;
    else if (result === "sacrificeBunt") line.sh++;
    else {
      line.ab++;
      if (result === "strikeout") {
        line.so++;
        pitcher.so++;
      }
      if (
        result === "single" ||
        result === "double" ||
        result === "triple" ||
        result === "homeRun"
      ) {
        line.h++;
        off.hits++;
        pitcher.h++;
        if (result === "double") line.doubles++;
        if (result === "triple") line.triples++;
        if (result === "homeRun") {
          line.hr++;
          pitcher.hr++;
        }
      }
    }
  }
  if (e.steal) batterOf(e.steal.runner)[e.steal.safe ? "sb" : "cs"]++;

  pitcher.outs += ruling.outs.length;
  for (const out of ruling.outs) {
    if (out.credit.length === 0) continue;
    const maker = last(out.credit)!;
    fielderOf(maker).putouts++;
    for (const id of new Set(out.credit)) if (id !== maker) fielderOf(id).assists++;
  }
  for (const id of e.errors) {
    fielderOf(id).errors++;
    def.errors++;
  }

  for (const run of ruling.runs) {
    const before = lead(book, batting);
    batterOf(run.id).r++;
    off.runs++;
    off.line[off.line.length - 1]!++;
    const charged = (def.pitchers[run.pitcher] ??= pitcherLine(0, 0));
    charged.r++;
    if (run.earned) charged.er++;
    if (run.pitcher !== e.pitcher) pitcher.inheritedScored++;
    if (before === -1 && pitcher.cameInWith > 0) pitcher.lostLead = true;
    if (before === 0) {
      // They have just gone ahead: these two win and lose if it stays that way.
      // Null stands for a starter who has yet to throw his first pitch.
      book.now.toWin = last(off.mound) ?? null;
      book.now.toLose = run.pitcher;
    }
    if (before === -1) book.now.toWin = book.now.toLose = null;
  }

  if (result !== null || e.steal || e.away || ruling.runs.length > 0 || ruling.outs.length > 0)
    book.plays.push({
      n: e.n,
      inning: book.now.inning,
      batting,
      batter: e.batter,
      pitcher: e.pitcher,
      result,
      fieldedBy: e.fieldedBy,
      outs: ruling.outs.length,
      runs: ruling.runs.length,
      steal: e.steal ? e.steal.safe : null,
      away: e.away,
      score: [book.teams[0].runs, book.teams[1].runs],
    });
  book.now.left += (result === null ? 0 : 1) - ruling.runs.length - ruling.outs.length;
  book.now.onBase = ruling.bases.flatMap((r) => (r ? [r.id] : []));
};

/** Wins, losses, saves, holds and blown saves, by the same rules as today's records. */
const decide = (book: Book): void => {
  const winner: Side = book.teams[0].runs > book.teams[1].runs ? 0 : 1;
  const { toWin, toLose } = book.now;
  const team = book.teams[winner];
  let win = toWin ?? team.mound[0]!;
  // A starter needs five innings to win; otherwise it goes to the reliever who got the most outs.
  if (win === team.mound[0] && team.mound.length > 1 && team.pitchers[win]!.outs < 15)
    win = team.mound
      .slice(1)
      .reduce((best, id) => (team.pitchers[id]!.outs > team.pitchers[best]!.outs ? id : best));
  for (const side of [0, 1] as const) {
    const { mound, pitchers } = book.teams[side];
    mound.forEach((id, i) => {
      const line = pitchers[id]!;
      const leads = i > 0 && line.cameInWith > 0;
      // The tying run on base, at bat or next up.
      const near = leads && line.cameInWith - line.inherited <= 2;
      const close = near || (leads && line.cameInWith <= 3);
      if (side === winner && id === win) line.decision = "win";
      else if (side !== winner && id === toLose) line.decision = "loss";
      else if (close && line.lostLead) line.decision = "blownSave";
      else if (side === winner && leads && i === mound.length - 1) {
        const isSave = line.outs >= 9 || (close && line.outs >= (near ? 1 : 3));
        line.decision = isSave ? "save" : null;
      } else if (side === winner && close && line.outs > 0) line.decision = "hold";
    });
  }
};

type Unnumbered<T> = T extends unknown ? Omit<T, "n" | "inning"> : never;

const write = (book: Book, e: GameEvent): void => {
  const { now } = book;
  const decided = (note: Unnumbered<DecisionNote>) =>
    book.decisions.push({ n: e.n, inning: now.inning, ...note });
  switch (e.type) {
    case "strategy":
      decided({ side: e.side, kind: "strategy", value: e.value, by: "computer" });
      return;
    case "ordered": {
      const { order } = e;
      if (order.do === "strategy")
        decided({ side: order.side, kind: "strategy", value: order.value, by: "person" });
      if (order.do === "shift")
        decided({ side: order.side, kind: "shiftOrder", on: order.on, by: "person" });
      if (order.do === "settings")
        decided({ side: order.side, kind: "settings", value: order.value, by: "person" });
      return;
    }
    case "halfStart":
      now.inning = e.inning;
      now.batting = e.batting;
      now.fresh = true;
      now.onBase = e.runnerOnSecond ? [e.runnerOnSecond] : [];
      now.left = now.onBase.length;
      book.innings = e.inning;
      book.teams[e.batting].line.push(0);
      return;
    case "halfEnd":
      book.teams[e.batting].leftOnBase += now.left;
      return;
    case "pitch":
      onMound(book, other(now.batting), e.pitcher).pitches++;
      return;
    case "call": {
      const team = book.teams[other(now.batting)];
      if (e.call !== "ball" && e.call !== "hitBatter") team.pitchers[last(team.mound)!]!.strikes++;
      return;
    }
    case "changed": {
      const team = book.teams[e.side];
      if (!e.stays) {
        const slot = team.order.find((held) => last(held) === e.out);
        if (slot) slot.push(e.in);
        now.onBase = now.onBase.map((id) => (id === e.out ? e.in : id));
      }
      const { side, out, as, by } = e;
      // A pinch hitter sent up from the prompt is already in the log.
      const before = book.decisions[book.decisions.length - 1];
      if (before?.kind === "pinchHitter" && before.n === e.n - 1 && as === "bat") return;
      decided({ side, kind: "change", out, in: e.in, as, by });
      return;
    }
    case "decided": {
      // Every pitch and swing is a decision too, but only a person's calls for the log.
      if (e.seat.role === "player") return;
      const { kind, by, value, chance } = e;
      decided({ side: e.seat.side, kind, by, value, chance });
      return;
    }
    case "playOver":
      return writePlay(book, e);
    case "gameEnd":
      book.over = true;
      book.walkOff = e.walkOff;
      return decide(book);
  }
};

const copyLines = <T extends object>(lines: Record<string, T>): Record<string, T> =>
  Object.fromEntries(Object.entries(lines).map(([id, line]) => [id, { ...line }]));
const copyTeam = (team: TeamBook): TeamBook => ({
  ...team,
  line: [...team.line],
  order: team.order.map((held) => [...held]),
  mound: [...team.mound],
  batters: copyLines(team.batters),
  pitchers: copyLines(team.pitchers),
  fielders: copyLines(team.fielders),
});

/** Adds events to a book. The book passed in is not changed, and a repeated event is skipped. */
export const writeBook = (book: Book, events: readonly GameEvent[]): Book => {
  const next: Book = {
    ...book,
    teams: [copyTeam(book.teams[0]), copyTeam(book.teams[1])],
    plays: [...book.plays],
    decisions: [...book.decisions],
    now: { ...book.now, onBase: [...book.now.onBase] },
  };
  for (const e of events) {
    if (e.n < next.next) continue;
    if (e.n > next.next) throw new Error(`Event ${next.next} is missing; got ${e.n}`);
    next.next++;
    write(next, e);
  }
  return next;
};
