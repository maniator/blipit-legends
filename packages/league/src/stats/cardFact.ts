import { totalBattingByPlayer, totalPitchingByPlayer } from "./careers";
import { computeERA, formatIP } from "./pitcherGameStats";
import type { BatterGameStatRecord, PitcherGameStatRecord } from "./types";

export interface CardFactInput {
  /** Every line of one player, oldest first. */
  batting: BatterGameStatRecord[];
  pitching: PitcherGameStatRecord[];
  /**
   * The finished seasons the player was in, oldest first, with the ids of the regular games and
   * how many of them the team played. `name` goes into a sentence.
   */
  seasons: { name: string; gameIds: ReadonlySet<string>; teamGames: number; isChampion: boolean }[];
  /** The games that count toward a career: the regular seasons, without playoffs and exhibitions. */
  careerGameIds: ReadonlySet<string>;
  teamName: (teamId: string) => string;
}

const GAME_OUTS = 27;
/** As for the league's leaders, for each game of the team. */
const PLATE_APPEARANCES_PER_GAME = 3.1;
const OUTS_PER_GAME = 3;
const MANY_HOMERS = 25;
const MANY_STRIKEOUTS = 50;

const average = (value: number): string => value.toFixed(3).replace(/^0/, "");
const innings = (outs: number): string => formatIP(outs).replace(/\.0$/, "");

/**
 * One true sentence for the back of a player's card, or null when there is nothing worth saying.
 * The rarest feat comes first, and the latest of several. Small samples never make a fact: rates
 * need a finished season and as much playing time as a league leader needs.
 */
export function cardFact(input: CardFactInput): string | null {
  const { batting, pitching, seasons, careerGameIds, teamName } = input;
  const against = ({ opponentTeamId }: { opponentTeamId: string }) =>
    `in one game against the ${teamName(opponentTeamId)}`;

  const hitless = pitching.findLast((l) => l.outsPitched >= GAME_OUTS && l.hitsAllowed === 0);
  if (hitless) {
    return `Pitched ${innings(hitless.outsPitched)} hitless innings ${against(hitless)}.`;
  }
  const homers = batting.findLast(({ batting: b }) => b.homers >= 3);
  if (homers) return `Hit ${homers.batting.homers} home runs ${against(homers)}.`;
  const shutout = pitching.findLast((l) => l.outsPitched >= GAME_OUTS && l.runsAllowed === 0);
  if (shutout) {
    return `Pitched ${innings(shutout.outsPitched)} scoreless innings ${against(shutout)}.`;
  }
  const strikeouts = pitching.findLast((l) => l.strikeoutsRecorded >= 10);
  if (strikeouts) {
    return `Struck out ${strikeouts.strikeoutsRecorded} batters ${against(strikeouts)}.`;
  }
  const hits = batting.findLast(({ batting: b }) => b.hits >= 4);
  if (hits) return `Had ${hits.batting.hits} hits ${against(hits)}.`;

  for (const { name, gameIds, teamGames } of [...seasons].reverse()) {
    const isIn = ({ gameId }: { gameId: string }) => gameIds.has(gameId);
    const [bat] = totalBattingByPlayer(batting.filter(isIn));
    if (
      bat &&
      bat.atBats + bat.walks + bat.sacFlies >= PLATE_APPEARANCES_PER_GAME * teamGames &&
      bat.hits >= 0.3 * bat.atBats
    ) {
      return `Hit ${average(bat.hits / bat.atBats)} in ${name}.`;
    }
    const [pitch] = totalPitchingByPlayer(pitching.filter(isIn));
    const era = pitch && computeERA(pitch.earnedRuns, pitch.outsPitched);
    if (typeof era === "number" && pitch.outsPitched >= OUTS_PER_GAME * teamGames && era < 3) {
      return `Had a ${era.toFixed(2)} ERA in ${name}.`;
    }
  }

  const counts = ({ gameId }: { gameId: string }) => careerGameIds.has(gameId);
  const [career] = totalBattingByPlayer(batting.filter(counts));
  if (career && career.homers >= MANY_HOMERS) {
    return `Has hit ${career.homers} home runs in league games.`;
  }
  const [mound] = totalPitchingByPlayer(pitching.filter(counts));
  if (mound && mound.strikeoutsRecorded >= MANY_STRIKEOUTS) {
    return `Has struck out ${mound.strikeoutsRecorded} batters in league games.`;
  }

  const title = seasons.findLast(
    ({ isChampion, gameIds }) =>
      isChampion && [...batting, ...pitching].some(({ gameId }) => gameIds.has(gameId)),
  );
  return title ? `Played for the champions of ${title.name}.` : null;
}
