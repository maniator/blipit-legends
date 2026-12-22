import { totalBattingByPlayer, totalPitchingByPlayer } from "./careers";
import { battingLeaders, pitchingLeaders } from "./leaders";
import type { BatterGameStatRecord, PitcherGameStatRecord } from "./types";

export type SeasonLeaderKind = "avg" | "hr" | "rbi" | "era" | "strikeouts" | "saves";

export interface SeasonLeader {
  kind: SeasonLeaderKind;
  playerId: string;
  /** The team's own id, not its id in the season. */
  teamId: string;
  name: string;
  value: number;
  /** How many others have the same number. */
  tiedWith: number;
}

/** What the majors ask of a batting champion: 3.1 trips to the plate for each team game. */
const PLATE_APPEARANCES_PER_GAME = 3.1;
/** What the majors ask of an ERA champion: one inning for each team game. */
const OUTS_PER_GAME = 3;

type Line = { gameId: string; teamId: string; playerId: string };

const gamesByTeam = (lines: Line[]): Map<string, number> => {
  const games = new Map<string, Set<string>>();
  for (const { teamId, gameId } of lines) {
    games.set(teamId, (games.get(teamId) ?? new Set()).add(gameId));
  }
  return new Map([...games].map(([teamId, ids]) => [teamId, ids.size]));
};

/**
 * Who led the league, from the stat lines of its games. A kind nobody has a number in is left out,
 * and so is one nobody played enough for.
 */
export function seasonLeaders(
  batterLines: BatterGameStatRecord[],
  pitcherLines: PitcherGameStatRecord[],
): SeasonLeader[] {
  const teamOf = new Map(
    [...batterLines, ...pitcherLines].map(({ playerId, teamId }) => [playerId, teamId]),
  );
  const teamGames = gamesByTeam([...batterLines, ...pitcherLines]);
  const gamesFor = (playerId: string) => teamGames.get(teamOf.get(playerId) ?? "") ?? 0;

  const batters = totalBattingByPlayer(batterLines);
  const pitchers = totalPitchingByPlayer(pitcherLines);
  const regulars = batters.filter(
    ({ playerId, atBats, walks, sacFlies }) =>
      atBats + walks + sacFlies >= PLATE_APPEARANCES_PER_GAME * gamesFor(playerId),
  );
  const workhorses = pitchers.filter(
    ({ playerId, outsPitched }) => outsPitched >= OUTS_PER_GAME * gamesFor(playerId),
  );

  const { hrLeader, rbiLeader } = battingLeaders(batters, 1);
  const { savesLeader, strikeoutsLeader } = pitchingLeaders(pitchers, 1);
  const values: Record<SeasonLeaderKind, number[]> = {
    avg: regulars.map(({ hits, atBats }) => (atBats === 0 ? 0 : hits / atBats)),
    hr: batters.map(({ homers }) => homers),
    rbi: batters.map(({ rbi }) => rbi),
    era: workhorses.map(({ earnedRuns, outsPitched }) => (earnedRuns * 27) / outsPitched),
    strikeouts: pitchers.map(({ strikeoutsRecorded }) => strikeoutsRecorded),
    saves: pitchers.map(({ saves }) => saves),
  };
  const leaders = {
    avg: battingLeaders(regulars, 1).avgLeader,
    hr: hrLeader,
    rbi: rbiLeader,
    era: pitchingLeaders(workhorses, 1).eraLeader,
    strikeouts: strikeoutsLeader,
    saves: savesLeader,
  };

  return (Object.keys(leaders) as SeasonLeaderKind[]).flatMap((kind) => {
    const leader = leaders[kind];
    // An ERA of 0.00 is the best there is; every other 0 means that nobody did it.
    if (!leader || (leader.value === 0 && kind !== "era")) return [];
    const { playerId, nameAtGameTime: name, value } = leader;
    const tiedWith = values[kind].filter((other) => other === value).length - 1;
    return [{ kind, playerId, teamId: teamOf.get(playerId)!, name, value, tiedWith }];
  });
}
