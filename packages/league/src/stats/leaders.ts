import type {
  BattingLeader,
  PitchingLeader,
  TeamCareerBattingStatsRow,
  TeamCareerPitchingStatsRow,
} from "./types";

/** Minimum AB required for a player to qualify as the AVG leader. */
export const MIN_AB_FOR_AVG_LEADER = 20;
/** Minimum outs pitched required for a player to qualify as the ERA leader (30 outs = 10.0 IP). */
export const MIN_OUTS_FOR_ERA_LEADER = 30;

/**
 * Batting leaders (HR, AVG, RBI). Players below `minAb` can't lead in AVG.
 * Tie-breaking: value desc, then gamesPlayed desc, then name asc.
 */
export function battingLeaders(
  rows: TeamCareerBattingStatsRow[],
  minAb: number,
): {
  hrLeader: BattingLeader | null;
  avgLeader: BattingLeader | null;
  rbiLeader: BattingLeader | null;
} {
  const pickLeader = (
    candidates: TeamCareerBattingStatsRow[],
    valueFn: (r: TeamCareerBattingStatsRow) => number,
  ): BattingLeader | null => {
    if (candidates.length === 0) return null;
    const sorted = [...candidates].sort((a, b) => {
      const diff = valueFn(b) - valueFn(a);
      if (diff !== 0) return diff;
      const gDiff = b.gamesPlayed - a.gamesPlayed;
      if (gDiff !== 0) return gDiff;
      return a.nameAtGameTime.localeCompare(b.nameAtGameTime, "en");
    });
    const top = sorted[0];
    return {
      playerId: top.playerId,
      nameAtGameTime: top.nameAtGameTime,
      value: valueFn(top),
      gamesPlayed: top.gamesPlayed,
    };
  };

  const hrLeader = pickLeader(rows, (r) => r.homers);
  const rbiLeader = pickLeader(rows, (r) => r.rbi);
  const avgCandidates = rows.filter((r) => r.atBats >= minAb);
  const avgLeader = pickLeader(avgCandidates, (r) => (r.atBats === 0 ? 0 : r.hits / r.atBats));

  return { hrLeader, avgLeader, rbiLeader };
}

/**
 * Pitching leaders (ERA, SV, K). Pitchers below `minOuts` can't lead in ERA.
 * Tie-breaking: value desc (ERA: asc), then gamesPlayed desc, then name asc.
 */
export function pitchingLeaders(
  rows: TeamCareerPitchingStatsRow[],
  minOuts: number,
): {
  eraLeader: PitchingLeader | null;
  savesLeader: PitchingLeader | null;
  strikeoutsLeader: PitchingLeader | null;
} {
  const pickPitchingLeader = (
    candidates: TeamCareerPitchingStatsRow[],
    valueFn: (r: TeamCareerPitchingStatsRow) => number,
    sortAsc = false,
  ): PitchingLeader | null => {
    if (candidates.length === 0) return null;
    const sorted = [...candidates].sort((a, b) => {
      const aVal = valueFn(a);
      const bVal = valueFn(b);
      const diff = sortAsc ? aVal - bVal : bVal - aVal;
      if (diff !== 0) return diff;
      const gDiff = b.gamesPlayed - a.gamesPlayed;
      if (gDiff !== 0) return gDiff;
      return a.nameAtGameTime.localeCompare(b.nameAtGameTime, "en");
    });
    const top = sorted[0];
    return {
      playerId: top.playerId,
      nameAtGameTime: top.nameAtGameTime,
      value: valueFn(top),
      gamesPlayed: top.gamesPlayed,
    };
  };

  const eraCandidates = rows.filter((r) => r.outsPitched >= minOuts);
  const eraLeader = pickPitchingLeader(
    eraCandidates,
    // ERA formula: (earnedRuns * 27) / outsPitched — this is equivalent to the
    // standard baseball formula (earnedRuns * 9) / IP because 3 outs = 1 IP.
    // Using outs directly avoids a division then multiplication by 3.
    // Mirrors computeERA in computePitcherGameStats.ts.
    (r) => (r.outsPitched === 0 ? Infinity : (r.earnedRuns * 27) / r.outsPitched),
    true, // lower ERA is better
  );
  const savesLeader = pickPitchingLeader(rows, (r) => r.saves);
  const strikeoutsLeader = pickPitchingLeader(rows, (r) => r.strikeoutsRecorded);

  return { eraLeader, savesLeader, strikeoutsLeader };
}
