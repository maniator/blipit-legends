import { readySpots, type Running, type Situation } from "@blipit/engine";
import type { OnePitchModifier } from "@feat/gameplay/context/decisionTypes";
import type { OfficialScore, State } from "@feat/gameplay/context/gameStateTypes";

import type { Side } from "./teams";

const both = <T>(read: (side: Side) => T): [T, T] => [read(0), read(1)];

const signOf = (order: Situation["order"]): OnePitchModifier => (order === "bunt" ? null : order);

type Scoreboard = Pick<
  State,
  "inning" | "atBat" | "outs" | "balls" | "strikes" | "baseLayout" | "baseRunnerIds" | "gameOver"
>;

const EMPTY = { baseLayout: [0, 0, 0], baseRunnerIds: [null, null, null] } as const;

const scoreboard = ({ game, book }: Running): Scoreboard => {
  const { now, phase } = game;
  const gameOver = phase.at === "final";
  const clear = { ...EMPTY, outs: 0, balls: 0, strikes: 0, gameOver };
  // The engine starts the first inning with the first pitch.
  if (now.inning === 0) return { ...clear, inning: 1, atBat: 0 } as unknown as Scoreboard;
  // Today's screens show a finished game at the start of the half inning that won't be played,
  // except after a walk-off.
  if (gameOver && !book.walkOff) {
    const topEnded = now.batting === 0;
    return {
      ...clear,
      inning: topEnded ? now.inning : now.inning + 1,
      atBat: topEnded ? 1 : 0,
    } as unknown as Scoreboard;
  }
  return {
    inning: now.inning,
    atBat: now.batting,
    outs: Math.min(2, now.outs),
    balls: now.balls,
    strikes: now.strikes,
    baseLayout: now.bases.map((runner) => (runner ? 1 : 0)) as State["baseLayout"],
    baseRunnerIds: now.bases.map((runner) => runner?.id ?? null) as State["baseRunnerIds"],
    gameOver,
  };
};

const officialScore = ({ teams }: Running["book"]): OfficialScore => {
  const pitcherWith = (decision: "win" | "loss") =>
    teams
      .flatMap(({ pitchers }) => Object.entries(pitchers))
      .find(([, line]) => line.decision === decision)?.[0] ?? "";
  return {
    errors: [teams[0].errors, teams[1].errors],
    winnerId: pitcherWith("win"),
    loserId: pitcherWith("loss"),
  };
};

/** Older engine saves had no fielder throwing hands; keep any hands already recorded in the view. */
export const restoreThrowingSetup = (view: State, setup: Running["game"]["setup"]) => {
  const teams = both((side) => {
    const sheet = setup.teams[side];
    return {
      ...sheet,
      players: Object.fromEntries(
        Object.entries(sheet.players).map(([id, player]) => {
          const recorded = view.playerOverrides?.[side]?.[id]?.throwingHand;
          const pitcher = view.rosterPitchers?.[side]?.includes(id);
          const throws =
            !pitcher && recorded === undefined && player.bats !== "S" ? player.bats : player.throws;
          return [id, throws === player.throws ? player : { ...player, throws }];
        }),
      ),
    };
  });
  return { ...setup, teams };
};

export const restoreThrows = (view: State, running: Running): Running => ({
  ...running,
  game: { ...running.game, setup: restoreThrowingSetup(view, running.game.setup) },
});

export const withThrowingHands = (view: State, setup: Running["game"]["setup"]): State => ({
  ...view,
  playerOverrides: both((side) => ({
    ...view.playerOverrides[side],
    ...Object.fromEntries(
      Object.values(setup.teams[side].players).map((player) => [
        player.id,
        { ...view.playerOverrides[side][player.id], throwingHand: player.throws },
      ]),
    ),
  })),
});

/** Reads where the engine's game stands into the state that today's screens show. */
export const show = (view: State, running: Running): State => {
  const { game, book } = running;
  const { now } = game;
  const board = scoreboard(running);
  const pitchers = view.rosterPitchers;
  const { asked } = now;
  return {
    ...withThrowingHands(view, game.setup),
    ...board,
    ...(board.gameOver && { officialScore: officialScore(book) }),
    score: [now.score[0], now.score[1]],
    inningRuns: both((side) => book.teams[side].line),
    batterIndex: both((side) => now.teams[side].up),
    lineupOrder: both((side) => now.teams[side].batting),
    slotHistory: both((side) => book.teams[side].order),
    rosterBench: both((side) => {
      const { bench, used } = now.teams[side];
      return [...bench, ...used.filter((id) => !pitchers[side].includes(id))];
    }),
    substitutedOut: both((side) => now.teams[side].used),
    activePitcherIdx: both((side) => {
      const idx = pitchers[side].indexOf(now.teams[side].fielders.P);
      // Someone batted for the pitcher, and the next one hasn't come in yet.
      return idx < 0 ? view.activePitcherIdx[side] : idx;
    }),
    pitcherPitchCount: both((side) => now.teams[side].pitches),
    pitcherBattersFaced: both((side) => now.teams[side].battersFaced),
    batterPlateAppearances: both((side) => now.teams[side].turns),
    onePitchModifier: signOf(now.order),
    pinchHitterStrategy: now.style,
    defensiveShift: now.teams[board.atBat === 0 ? 1 : 0].shift,
    ...(now.inning > 0 && !board.gameOver && { fielderSpots: readySpots(game) }),
    defensiveShiftOffered: asked.includes("half:shift"),
    suppressNextDecision: asked.includes("afterWalk"),
  };
};
