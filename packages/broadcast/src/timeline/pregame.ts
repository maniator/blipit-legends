import type {
  ActorRole,
  BoothBeat,
  Cue,
  Pacing,
  PregameMoment,
  Shot,
} from "@blipit/scene3d/timeline/types";
import type { State } from "@feat/gameplay/context/index";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";

import { assemble } from "./assemble";
import { fillBench } from "./bench";
import type { PitchingPlans } from "./bullpen";
import { fillPens } from "./bullpen";
import { postCoaches } from "./coaches";
import { buildLoosening } from "./loosenUp";
import type { SavedPlayerLooks } from "./physique";
import type { PlayScript } from "./playScript";
import { ScriptDraft } from "./scriptDraft";
import type { Stage, StagePlayer } from "./stage";
import { castFor, stageAfter } from "./stage";

/**
 * What a broadcast shows before the first pitch, in two acts. In the first both teams loosen up on
 * the grass during the welcome; nobody is on the infield. In the second the home side takes the
 * field and gets loose there, behind the starting pitchers and both batting orders. On television
 * and radio the warm-ups are the picture behind the introductions, so they add no waiting.
 */

/** Seconds at which each part begins. The announcers' words are written to fit in between. */
interface Rundown {
  /** The teams are done loosening up. Null where there is no time for it. */
  loose: number | null;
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
    loose: 23,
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
    loose: 11,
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
    loose: 23,
    welcome: 8,
    title: 5,
    starters: 23,
    away: 31,
    home: 40,
    read: false,
    clear: 49,
    ready: 52,
  },
  // The stands have no graphics to look at. They watch the teams loosen up and the home side take
  // the field.
  seat: {
    loose: 12,
    welcome: 8,
    title: 5,
    starters: null,
    away: null,
    home: null,
    read: false,
    clear: 34,
    ready: 37,
  },
  fast: {
    loose: null,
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

/** What the cameras show once the home side is on the field. */
const shotsOf = (state: State, plan: Rundown): Shot[] => {
  const look = (kind: Shot["kind"], subject: Shot["subject"] = null) => ({ kind, subject });
  const pitcher = { ...look("pitcher_close", "P"), opens: true };
  const live = { ...look("center_field"), t: plan.clear };
  if (plan.starters === null || plan.away === null || plan.home === null)
    return [...spread([look("overview"), pitcher], plan.loose ?? 0, plan.clear), live];
  const { away, home, starters } = plan;
  const thirds = [0, 1, 2].map((page) => {
    const role = fielderIn(state, page);
    return role ? look("player_close", role) : look("wide");
  });
  // The first hitter keeps to the dugout rail this early, behind a post. The next one is outside.
  const hitters = [look("player_close", "on_deck"), look("dugout"), look("wide")];
  return [
    ...spread([look("pitcher_profile", "P"), pitcher], starters, away),
    ...spread(plan.read ? hitters : hitters.slice(0, 2), away, home),
    ...spread(plan.read ? thirds : thirds.slice(1), home, plan.clear),
    live,
  ];
};

/**
 * Where everybody is as the home side takes the field. On the air it opens on the pitcher, so
 * the battery is at its posts already. Somebody in the stands sees them come out.
 */
const takingTheField = (state: State, loosening: PlayScript, fromStands: boolean): Stage => {
  const { players } = stageAfter(loosening);
  if (fromStands) return { players, holder: null };
  const battery = castFor(state).flatMap(
    ({ role, team, playerId, at, yaw, throws, side, equipment }): StagePlayer[] =>
      role === "P" || role === "C"
        ? [
            {
              role,
              team: team!,
              playerId,
              at,
              yaw,
              throws: throws ?? side,
              equipment,
              hasBat: false,
            },
          ]
        : [],
  );
  // The catcher sat on the bench until the cut.
  const elsewhere = players.filter(
    ({ playerId }) => !playerId || !battery.some((one) => one.playerId === playerId),
  );
  return { players: [...elsewhere, ...battery], holder: null };
};

/** Everything before the first pitch, from the two teams loosening up. Reveals nothing. */
export const buildPregame = (event: PlayEvent, options: PregameOptions): PlayScript => {
  const state = event.before;
  const { pacing, fromStands = false, plans, saved } = options;
  const plan = planFor(options);
  const from = plan.loose ?? 0;
  const loosening =
    plan.loose === null
      ? null
      : buildLoosening(event, { seconds: plan.loose, fromStands, plans, saved });
  const stage = loosening && takingTheField(state, loosening, fromStands);

  const draft = new ScriptDraft(state, saved);
  const wait = plan.ready - from;
  const assembly = assemble(draft, state, { stage, pacing, wait, begins: true });
  const seconds = Math.max(wait, assembly.ready);
  draft.quiet.push([0, seconds]);
  draft.hold(0, "P", "glove");
  draft.shots.length = 0;
  shotsOf(state, plan).forEach((shot) => draft.shot({ ...shot, t: shot.t - from }));
  postCoaches(draft, event, { ...assembly, contactAt: null, over: seconds });
  fillPens(draft, event, { stage, plans, seconds, fromStands });
  fillBench(draft, event, { stage, seconds });
  const field = draft.finish(event, seconds);

  const duration = from + seconds;
  const booth = (t: number | null, beat: BoothBeat): Cue[] =>
    t === null ? [] : [{ t, kind: "booth", beat }];
  const later = <T extends { t: number }>(list: readonly T[]): T[] =>
    list.map((one) => ({ ...one, t: one.t + from }));
  const cues: Cue[] = [
    ...(loosening?.cues ?? []),
    ...later(field.cues),
    ...booth(plan.welcome, "welcome"),
    ...booth(plan.starters, "starters"),
    ...(plan.read ? [...booth(plan.away, "lineup_away"), ...booth(plan.home, "lineup_home")] : []),
    { t: 0.4, kind: "organ", piece: "pregame", maxDuration: Math.max(2, plan.clear - 3) },
    { t: Math.min(duration, plan.clear + 0.5), kind: "umpire", call: "play_ball" },
  ];
  const whole = {
    ...field,
    duration,
    cues: cues.sort((a, b) => a.t - b.t),
    shots: [...(loosening?.shots ?? []), ...later(field.shots)],
    boards: boardsOf(state, plan),
  };
  if (!loosening) return whole;
  return {
    ...whole,
    acts: [
      { from: 0, script: loosening },
      { from, script: field },
    ],
  };
};
