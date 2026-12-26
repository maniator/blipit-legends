import * as React from "react";

import {
  type PlayoffSeries,
  type TeamStandingRow,
  type TitleRace,
  titleRace,
} from "@blipit/league";
import UniformDrawing from "@feat/customTeams/components/UniformDrawing";
import type { SeasonRecord } from "@feat/league/storage/types";
import { isTheFinal, roundInText } from "@feat/leagues/utils/playoffNames";
import { seasonTeamNames } from "@feat/leagues/utils/seasonTeamNames";
import TeamLogo from "@feat/teamLogos/components/TeamLogo";
import Icon from "@shared/components/Icon";
import { textOn } from "@shared/utils/teamColors";

import {
  Card,
  ChampionName,
  Confetti,
  ConfettiPiece,
  Eyebrow,
  RecordLabel,
  RecordRow,
  RecordValue,
  Story,
  Uniform,
  Words,
} from "./championStyles";
import { formatRecord, formatWinPct, ordinal, signed } from "./format";
import type { RecapTeam } from "./useSeasonRecap";

type Props = {
  season: SeasonRecord;
  champion: RecapTeam;
  teams: RecapTeam[];
  standings: TeamStandingRow[];
  series: PlayoffSeries[];
  /** Whether it takes the place of the button that ended the season. */
  takesFocus: boolean;
};

const CONFETTI_PIECES = 28;

/** Seasons whose confetti fell since the app was opened. Once is a party, every visit is a delay. */
const celebrated = new Set<string>();

const list = new Intl.ListFormat("en");

const raceStory = (
  { champion, rivals, gamesAhead, decidedBy }: TitleRace,
  nameOf: (id: string) => string,
): string => {
  const names =
    rivals.length > 2
      ? `${rivals.length} other teams`
      : list.format(rivals.map(({ seasonTeamId }) => nameOf(seasonTeamId)));
  if (decidedBy === "record") {
    return `Finished ${gamesAhead} ${gamesAhead === 1 ? "game" : "games"} ahead of ${names}.`;
  }
  const tie = `Tied at ${formatRecord(champion)} with ${names}`;
  switch (decidedBy) {
    case "head-to-head":
      return `${tie}, and won on their games against each other.`;
    case "run-differential":
      return `${tie}, and won on run differential.`;
    case "coin-flip":
      return `${tie}. Run differential was the same too, so a draw decided it.`;
  }
};

/** The team that won it all, in its own colors. */
const ChampionCard: React.FunctionComponent<Props> = ({
  season,
  champion,
  teams,
  standings,
  series,
  takesFocus,
}) => {
  const [withConfetti] = React.useState(() => !celebrated.has(season.id));
  React.useEffect(() => {
    celebrated.add(season.id);
  }, [season.id]);

  const { record, colors, logo } = champion;
  const finalSeries = series.at(-1) ?? null;
  const names = seasonTeamNames(record);
  const nameOf = (id: string) => {
    const team = teams.find((each) => each.record.id === id);
    return team ? seasonTeamNames(team.record).full : "the runner-up";
  };
  const row = standings.find(({ seasonTeamId }) => seasonTeamId === record.id);
  const race = finalSeries ? null : titleRace(standings, record.id);
  const beaten = finalSeries?.winner === record.id ? finalSeries.loser : null;
  const nameRef = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => {
    if (takesFocus) nameRef.current?.focus();
  }, [takesFocus]);

  const managed = teams.find(
    (each) => season.userCustomTeamId && each.record.customTeamId === season.userCustomTeamId,
  );
  const managedPlace = standings.findIndex(
    ({ seasonTeamId }) => seasonTeamId === managed?.record.id,
  );
  const lostBefore = series.find(
    ({ round, loser }) => !isTheFinal(round) && loser === managed?.record.id,
  );
  const lossStory =
    lostBefore?.winner && lostBefore.loser
      ? ` and lost ${lostBefore.wins[lostBefore.loser]}–${lostBefore.wins[lostBefore.winner]} to ${nameOf(lostBefore.winner)} in ${roundInText(season, lostBefore.round, "the")}`
      : "";
  const managedStory =
    managed?.record.id === record.id
      ? "You managed them all the way."
      : managed && managedPlace >= 0 && managed.record.id !== beaten
        ? `Your team, ${nameOf(managed.record.id)}, came ${ordinal(managedPlace + 1)}${finalSeries ? " in the regular season" : ""} at ${formatRecord(standings[managedPlace])}${lossStory}.`
        : null;

  return (
    <Card
      $colors={colors}
      $ink={textOn(colors.primary)}
      aria-labelledby={`champion-${season.id}`}
      data-testid="champion-card"
    >
      {withConfetti && (
        <Confetti aria-hidden="true">
          {Array.from({ length: CONFETTI_PIECES }, (_, piece) => (
            <ConfettiPiece key={piece} $piece={piece} $team={colors.secondary} />
          ))}
        </Confetti>
      )}
      <Words>
        <TeamLogo team={logo} size={72} />
        <Eyebrow>
          <Icon name="trophy" /> {season.name} champions
        </Eyebrow>
        <ChampionName ref={nameRef} tabIndex={-1} id={`champion-${season.id}`}>
          {names.full}
        </ChampionName>
        {row && (
          <RecordRow>
            <div>
              <RecordValue>{formatRecord(row)}</RecordValue>
              <RecordLabel>Record</RecordLabel>
            </div>
            <div>
              <RecordValue>{formatWinPct(row.winPct)}</RecordValue>
              <RecordLabel>Win pct</RecordLabel>
            </div>
            <div>
              <RecordValue>{signed(row.runDifferential)}</RecordValue>
              <RecordLabel>Run diff</RecordLabel>
            </div>
          </RecordRow>
        )}
        {finalSeries && beaten && (
          <Story>
            Beat {beaten === managed?.record.id ? "your team, " : ""}
            {nameOf(beaten)}
            {beaten === managed?.record.id ? "," : ""} {finalSeries.wins[record.id]}–
            {finalSeries.wins[beaten]} in the final.
          </Story>
        )}
        {race && <Story>{raceStory(race, nameOf)}</Story>}
        {managedStory && <Story>{managedStory}</Story>}
      </Words>
      <Uniform viewBox="0 0 120 150" $outline={textOn(colors.primary)} aria-hidden="true">
        <UniformDrawing team={logo} colors={colors} letters={names.short} site="home" />
      </Uniform>
    </Card>
  );
};

export default ChampionCard;
