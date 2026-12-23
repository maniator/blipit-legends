import type {
  ActorRole,
  BoothBeat,
  Pacing,
  PregameMoment,
  Shot,
} from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { State } from "@feat/gameplay/context/index";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";

import { assemble } from "./assemble";
import { fillBench } from "./bench";
import type { PitchingPlans } from "./bullpen";
import { fillPens } from "./bullpen";
import { postCoaches } from "./coaches";
import type { SavedPlayerLooks } from "./physique";
import { ScriptDraft } from "./scriptDraft";
import { castFor } from "./stage";

/**
 * What a broadcast shows before the first pitch: the park, the starting pitchers, both batting
 * orders. The warm-ups are the picture behind the introductions, so they add no waiting.
 */

/** Seconds at which each part begins. The announcers' words are written to fit in between. */
interface Rundown {
  welcome: number;
  /** The matchup and its starting pitchers go up on the screen. */
  title: number;
  /** Null where there is no time to say it: the graphics do it alone. */
  starters: number | null;
  away: number | null;
  home: number | null;
  /** The announcers read the batting orders. */
  read: boolean;
  /** The last graphic is gone. */
  clear: number;
  /** Everybody is set for the first pitch. */
  ready: number;
}

type RundownName = Exclude<Pacing, "instant"> | "unread" | "seat";

export const RUNDOWN: Record<RundownName, Rundown> = {
  // The stadium's own welcome comes first, and the announcers let it finish.
  realistic: {
    welcome: 8,
    title: 5,
    starters: 23,
    away: 33,
    home: 61,
    read: true,
    clear: 89,
    ready: 92,
  },
  brisk: {
    welcome: 0.4,
    title: 1,
    starters: 11,
    away: 19,
    home: 27,
    read: false,
    clear: 35,
    ready: 37,
  },
  // At the realistic pace too, nobody waits through a reading that is not there to be heard.
  unread: {
    welcome: 8,
    title: 5,
    starters: 23,
    away: 31,
    home: 40,
    read: false,
    clear: 49,
    ready: 52,
  },
  // The stands have no graphics to look at. They watch the home side take the field.
  seat: {
    welcome: 8,
    title: 5,
    starters: null,
    away: null,
    home: null,
    read: false,
    clear: 21,
    ready: 24,
  },
  fast: {
    welcome: 0.2,
    title: 0.2,
    starters: null,
    away: null,
    home: null,
    read: false,
    clear: 6.5,
    ready: 7,
  },
};

/** The order goes up three hitters at a time, at the speed it is usually read. */
const PER_BOARD = 3;
/** Seconds of a batting order before its first name, and those that three hitters take. */
const HEADING = 2;
const READING = 7.2;

export interface PregameOptions {
  pacing: Exclude<Pacing, "instant">;
  fromStands?: boolean;
  /** Someone can be heard reading the batting orders. */
  read?: boolean;
  /** Who may relieve whom, for the bullpens. */
  plans?: PitchingPlans;
  /** How the players look, where that is saved. */
  saved?: SavedPlayerLooks;
}

const planFor = ({ pacing, fromStands, read = true }: PregameOptions): Rundown => {
  if (pacing === "fast") return RUNDOWN.fast;
  if (fromStands) return RUNDOWN.seat;
  if (pacing === "brisk") return RUNDOWN.brisk;
  return read ? RUNDOWN.realistic : RUNDOWN.unread;
};

/** No pitch has been thrown and nobody has batted. */
export const isUntouched = (state: State): boolean =>
  state.inning === 1 &&
  state.atBat === 0 &&
  !state.gameOver &&
  state.outs + state.balls + state.strikes === 0 &&
  state.batterIndex.every((slot) => slot === 0) &&
  (state.pitcherPitchCount ?? []).every((count) => count === 0) &&
  state.playLog.length === 0;

const boardsOf = (state: State, plan: Rundown): PregameMoment[] => {
  const lineup = (team: 0 | 1, from: number | null, until: number | null): PregameMoment[] => {
    if (from === null || until === null) return [];
    const size = state.lineupOrder?.[team]?.length || 9;
    const boards = Math.ceil(size / PER_BOARD);
    const timeOf = (page: number) =>
      plan.read ? from + HEADING + page * READING : from + (page * (until - from)) / boards;
    return Array.from({ length: boards }, (_, page) => ({
      t: page === 0 ? from : timeOf(page),
      board: { kind: "lineup", team, page },
    }));
  };
  return [
    { t: plan.title, board: { kind: "title" } },
    ...lineup(0, plan.away, plan.home),
    ...lineup(1, plan.home, plan.clear),
    { t: plan.clear, board: null },
  ];
};

/** Cuts evenly between looks from one moment to the next. */
const spread = (looks: Omit<Shot, "t">[], from: number, until: number): Shot[] =>
  looks.map((look, i) => ({ ...look, t: from + ((until - from) * i) / looks.length }));

/** Whoever of the home side bats in this third of the order and can be found on the field. */
const fielderIn = (state: State, page: number): ActorRole | null => {
  const order = state.lineupOrder?.[1] ?? [];
  const ids = order.slice(page * PER_BOARD, (page + 1) * PER_BOARD);
  const found = castFor(state).find(
    ({ role, playerId }) => role !== "P" && playerId !== null && ids.includes(playerId),
  );
  return found?.role ?? null;
};

const shotsOf = (state: State, plan: Rundown): Shot[] => {
  const look = (kind: Shot["kind"], subject: Shot["subject"] = null) => ({ kind, subject });
  const pitcher = { ...look("pitcher_close", "P"), opens: true };
  const live = { ...look("center_field"), t: plan.clear };
  if (plan.starters === null || plan.away === null || plan.home === null)
    return [...spread([look("overview"), pitcher], 0, plan.clear), live];
  const { away, home, starters } = plan;
  const thirds = [0, 1, 2].map((page) => {
    const role = fielderIn(state, page);
    return role ? look("player_close", role) : look("wide");
  });
  // The first hitter keeps to the dugout rail this early, behind a post. The next one is outside.
  const hitters = [look("player_close", "on_deck"), look("dugout"), look("wide")];
  return [
    ...spread([look("overview"), look("wide"), look("crowd")], 0, starters),
    ...spread([look("pitcher_profile", "P"), pitcher], starters, away),
    ...spread(plan.read ? hitters : hitters.slice(0, 2), away, home),
    ...spread(plan.read ? thirds : thirds.slice(1), home, plan.clear),
    live,
  ];
};

/** Everything before the first pitch, from the two teams taking the field. Reveals nothing. */
export const buildPregame = (event: PlayEvent, options: PregameOptions): PlayScript => {
  const state = event.before;
  const { pacing, fromStands = false, plans } = options;
  const plan = planFor(options);
  const draft = new ScriptDraft(state, options.saved);
  const assembly = assemble(draft, state, { stage: null, pacing, wait: plan.ready });
  const duration = Math.max(plan.ready, assembly.ready);
  draft.quiet.push([0, duration]);
  draft.hold(0, "P", "glove");
  draft.shots.length = 0;
  shotsOf(state, plan).forEach((shot) => draft.shot(shot));

  const booth = (t: number | null, beat: BoothBeat) =>
    t !== null && draft.cue({ t, kind: "booth", beat });
  booth(plan.welcome, "welcome");
  booth(plan.starters, "starters");
  if (plan.read) {
    booth(plan.away, "lineup_away");
    booth(plan.home, "lineup_home");
  }
  draft.cue({ t: 0.4, kind: "organ", piece: "pregame", maxDuration: Math.max(2, plan.clear - 3) });
  draft.cue({
    t: Math.min(duration, plan.clear + 0.5),
    kind: "umpire",
    call: "play_ball",
  });

  postCoaches(draft, event, {
    ...assembly,
    stage: null,
    edits: pacing !== "realistic",
    contactAt: null,
    over: duration,
  });
  fillPens(draft, event, { stage: null, plans, seconds: duration, fromStands });
  fillBench(draft, event, { stage: null, seconds: duration, fromStands });
  return { ...draft.finish(event, duration), boards: boardsOf(state, plan) };
};
