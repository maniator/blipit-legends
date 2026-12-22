import * as React from "react";

import { type TeamStandingRow, type TitleRace, titleRace } from "@blipit/league";
import UniformDrawing from "@feat/customTeams/components/UniformDrawing";
import type { SeasonRecord } from "@feat/league/storage/types";
import { seasonTeamNames } from "@feat/leagues/utils/seasonTeamNames";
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
  takesFocus?: boolean;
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
  return decidedBy === "run-differential"
    ? `${tie}, and won on run differential.`
    : `${tie}. Run differential was the same too, so a draw decided it.`;
};

/** The team that won it all, in its own colors. */
const ChampionCard: React.FunctionComponent<Props> = ({
  season,
  champion,
  teams,
  standings,
  takesFocus = false,
}) => {
  const [withConfetti] = React.useState(() => !celebrated.has(season.id));
  React.useEffect(() => {
    celebrated.add(season.id);
  }, [season.id]);

  const cardRef = React.useRef<HTMLElement>(null);
  React.useEffect(() => {
    if (takesFocus) cardRef.current?.focus();
  }, [takesFocus]);

  const { record, colors } = champion;
  const names = seasonTeamNames(record);
  const nameOf = (id: string) => {
    const team = teams.find((each) => each.record.id === id);
    return team ? seasonTeamNames(team.record).full : "the runner-up";
  };
  const row = standings.find(({ seasonTeamId }) => seasonTeamId === record.id);
  const race = titleRace(standings, record.id);

  const managed = teams.find(
    (each) => season.userCustomTeamId && each.record.customTeamId === season.userCustomTeamId,
  );
  const managedPlace = standings.findIndex(
    ({ seasonTeamId }) => seasonTeamId === managed?.record.id,
  );
  const managedStory =
    managed?.record.id === record.id
      ? "You managed them all the way."
      : managed && managedPlace >= 0
        ? `Your team, ${nameOf(managed.record.id)}, came ${ordinal(managedPlace + 1)} at ${formatRecord(standings[managedPlace])}.`
        : null;

  return (
    <Card
      ref={cardRef}
      tabIndex={-1}
      $colors={colors}
      $ink={textOn(colors.primary)}
      aria-labelledby={`champion-of-${season.id} champion-${season.id}`}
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
        <Eyebrow id={`champion-of-${season.id}`}>
          <Icon name="trophy" /> {season.name} champions
        </Eyebrow>
        <ChampionName id={`champion-${season.id}`}>{names.full}</ChampionName>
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
        {race && <Story>{raceStory(race, nameOf)}</Story>}
        {managedStory && <Story>{managedStory}</Story>}
      </Words>
      <Uniform viewBox="0 0 120 150" $outline={textOn(colors.primary)} aria-hidden="true">
        <UniformDrawing colors={colors} letters={names.short} site="home" />
      </Uniform>
    </Card>
  );
};

export default ChampionCard;
