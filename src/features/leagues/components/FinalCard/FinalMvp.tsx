import * as React from "react";

import { type FinalMvp as Mvp, finalMvp, formatIP } from "@blipit/league";
import type { SeasonTeamRecord } from "@feat/league/storage/types";
import { useStoredRecords } from "@feat/leagues/hooks/useStoredRecords";
import { type SeasonPlayerLocationState, seasonPlayerPath } from "@feat/leagues/utils/leaguePaths";

import type { BatterGameStatRecord, PitcherGameStatRecord } from "@storage/types";

import { MvpLine, MvpLink } from "./styles";

type Props = {
  gameIds: string[];
  winner: SeasonTeamRecord;
};

const battingLine = ({ batting }: Mvp): string | null => {
  if (!batting || batting.atBats + batting.walks === 0) return null;
  const { hits, atBats, homers, rbi } = batting;
  return [`${hits} for ${atBats}`, homers > 0 && `${homers} HR`, rbi > 0 && `${rbi} RBI`]
    .filter(Boolean)
    .join(", ");
};

const pitchingLine = ({ pitching }: Mvp): string | null =>
  pitching &&
  `${formatIP(pitching.outsPitched)} IP, ${pitching.earnedRuns} ER, ${pitching.strikeoutsRecorded} K`;

/** The most valuable player of a final that is over, from the stats of its games. */
const FinalMvp: React.FunctionComponent<Props> = ({ gameIds, winner }) => {
  const key = gameIds.join();
  const query = React.useMemo(() => ({ selector: { gameId: { $in: key.split(",") } } }), [key]);
  const batters = useStoredRecords<BatterGameStatRecord>("batterGameStats", query);
  const pitchers = useStoredRecords<PitcherGameStatRecord>("pitcherGameStats", query);
  const mvp =
    batters.loading || pitchers.loading
      ? null
      : finalMvp(batters.records, pitchers.records, winner.customTeamId);
  if (!mvp) return null;

  const { seasonId, id: seasonTeamId } = winner;
  const state: SeasonPlayerLocationState = {
    back: { to: `/leagues/${seasonId}`, label: "Season" },
  };
  return (
    <MvpLine data-testid="final-mvp">
      Most valuable player:{" "}
      <MvpLink to={seasonPlayerPath(seasonId, seasonTeamId, mvp.playerId)} state={state}>
        {mvp.name}
      </MvpLink>{" "}
      ({[pitchingLine(mvp), battingLine(mvp)].filter(Boolean).join("; ")})
    </MvpLine>
  );
};

export default FinalMvp;
