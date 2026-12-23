import type { ScoreboardFeed, TeamLook } from "@blipit/scene3d/renderer/types";
import { sponsorOf } from "@feat/broadcast/booth/writer/commercials";
import {
  battingLine,
  battingStat,
  currentBatterId,
  currentPitcher,
  fieldingTeam,
  finalInning,
  pitcherEntry,
  playerName,
} from "@feat/broadcast/components/gameFacts";
import type { State } from "@feat/gameplay/context/index";
import { Hit } from "@shared/constants/hitTypes";

type Pair = [number, number];

const byTeam = (count: (team: 0 | 1) => number): Pair => [count(0), count(1)];

/** Everything the stadium screen shows, read from the state the audience is allowed to know. */
export const scoreboardFeed = (
  state: State,
  looks: readonly [TeamLook, TeamLook],
  about: Pick<ScoreboardFeed, "game" | "pacing" | "moment" | "commercialLine">,
): ScoreboardFeed => {
  const batterId = currentBatterId(state);
  const pitcher = currentPitcher(state);
  const fielding = fieldingTeam(state);
  const hits = state.playLog.filter(({ event }) => event !== Hit.Walk);
  // Innings without a run are left out of the state; the screen shows them as noughts.
  const runs = (team: 0 | 1): number[] =>
    Array.from(state.inningRuns[team], (scored: number | undefined) => scored ?? 0);
  return {
    ...about,
    away: looks[0].abbreviation,
    home: looks[1].abbreviation,
    score: [...state.score],
    inning: finalInning(state),
    // The simulator has already turned to the next half when the last out ends the game.
    half: state.gameOver && state.atBat === 0 ? 1 : state.atBat,
    balls: state.balls,
    strikes: state.strikes,
    outs: state.outs,
    commercial: sponsorOf(state),
    stats: {
      runs: [runs(0), runs(1)],
      hits: byTeam((team) => hits.filter((hit) => hit.team === team).length),
      homers: byTeam(
        (team) => hits.filter((hit) => hit.team === team && hit.event === Hit.Homerun).length,
      ),
      strikeouts: byTeam((team) => state.strikeoutLog.filter((k) => k.team !== team).length),
      batter: {
        id: batterId,
        name: playerName(state, state.atBat, batterId),
        today: battingLine(battingStat(state, state.atBat, batterId)),
      },
      pitcher: {
        name: pitcher.name,
        pitches: state.pitcherPitchCount[fielding] ?? 0,
        strikeouts: pitcherEntry(state, fielding, pitcher.id)?.strikeoutsRecorded ?? null,
      },
      scoringPosition: Boolean(state.baseLayout[1] || state.baseLayout[2]),
      final: state.gameOver,
    },
  };
};
