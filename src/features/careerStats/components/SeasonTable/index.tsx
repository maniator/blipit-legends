import * as React from "react";

import { formatWinPct } from "@feat/careerStats/hooks/careerStatsShared";
import {
  type CareerParts,
  type GamePart,
  type LeaguePart,
  recordOf,
  winsAndLosses,
} from "@feat/careerStats/utils/gameChoices";

import {
  LeagueRow,
  MoreButton,
  Note,
  PartButton,
  PartRow,
  Section,
  SectionTitle,
  Table,
} from "./styles";

/** Up to this many seasons all show. Of more, only the latest of the latest league do. */
const MOST_SEASONS = 8;
const FIRST_SEASONS = 5;

type RowProps = {
  part: GamePart;
  isChosen: boolean;
  onChoose: (key: string) => void;
  isIndented?: boolean;
  isTotal?: boolean;
};

const Row: React.FunctionComponent<RowProps> = ({
  part,
  isChosen,
  onChoose,
  isIndented = false,
  isTotal = false,
}) => {
  const record = recordOf(part.games);
  return (
    <PartRow $chosen={isChosen} $total={isTotal}>
      <th scope="row">
        <PartButton
          type="button"
          $indented={isIndented}
          aria-pressed={isChosen}
          aria-label={[part.fullName, part.note].filter(Boolean).join(", ")}
          onClick={() => onChoose(part.key)}
        >
          {part.label}
          {part.note && <Note $champions={part.note === "Champions"}>{part.note}</Note>}
        </PartButton>
      </th>
      <td>{winsAndLosses(record)}</td>
      <td>{formatWinPct(record.winPct)}</td>
      <td>{record.runsScored}</td>
      <td>{record.runsAllowed}</td>
    </PartRow>
  );
};

type Props = { parts: CareerParts; chosen: GamePart; onChoose: (key: string) => void };

/** A team's record in every season, with its playoffs, and in exhibitions. */
const SeasonTable: React.FunctionComponent<Props> = ({ parts, chosen, onChoose }) => {
  const [isOpen, setIsOpen] = React.useState(false);
  const titleId = React.useId();
  const { all, exhibitions, older, olderPlayoffs, leagues } = parts;
  const seasonCount = leagues.reduce((count, { seasons }) => count + seasons.length, 0);

  const rowOf = (part: GamePart, rest: Partial<RowProps> = {}) => (
    <Row
      key={part.key}
      part={part}
      isChosen={part.key === chosen.key}
      onChoose={onChoose}
      {...rest}
    />
  );

  const newestFirst = ({ seasons }: LeaguePart) => [...seasons].reverse();
  const isShort = seasonCount <= MOST_SEASONS;
  const firstOnes = (league: LeaguePart, i: number) => {
    if (isShort) return newestFirst(league);
    return i === 0 ? newestFirst(league).slice(0, FIRST_SEASONS) : [];
  };
  const isChosenHidden = leagues.some((league, i) =>
    newestFirst(league)
      .filter((season) => !firstOnes(league, i).includes(season))
      .some(({ key, playoffs }) => key === chosen.key || playoffs?.key === chosen.key),
  );
  const shows = (league: LeaguePart, i: number) =>
    isOpen || isChosenHidden ? newestFirst(league) : firstOnes(league, i);
  const canHide =
    seasonCount > leagues.reduce((count, league, i) => count + firstOnes(league, i).length, 0);

  return (
    <Section aria-labelledby={titleId}>
      <SectionTitle id={titleId}>Season by season</SectionTitle>
      <Table aria-labelledby={titleId} data-testid="season-by-season">
        <thead>
          <tr>
            <th scope="col">Season</th>
            <th scope="col" aria-label="Won and lost">
              W-L
            </th>
            <th scope="col" aria-label="Winning percentage">
              PCT
            </th>
            <th scope="col" aria-label="Runs scored">
              RS
            </th>
            <th scope="col" aria-label="Runs allowed">
              RA
            </th>
          </tr>
        </thead>
        {leagues.map((league, i) => (
          <tbody key={league.key}>
            <LeagueRow>
              <th scope="rowgroup" colSpan={5}>
                {league.name}
              </th>
            </LeagueRow>
            {shows(league, i).map((season) => (
              <React.Fragment key={season.key}>
                {rowOf(season)}
                {season.playoffs && rowOf(season.playoffs, { isIndented: true })}
              </React.Fragment>
            ))}
            {(league.seasons.length > 1 || shows(league, i).length === 0) && rowOf(league.whole)}
          </tbody>
        ))}
        <tbody>
          {older && rowOf(older)}
          {olderPlayoffs && rowOf(olderPlayoffs)}
          {exhibitions && rowOf(exhibitions)}
          {rowOf(all, { isTotal: true })}
        </tbody>
      </Table>
      {canHide && !isChosenHidden && (
        <MoreButton type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
          {isOpen ? "Show fewer seasons" : `Show all ${seasonCount} seasons`}
        </MoreButton>
      )}
    </Section>
  );
};

export default SeasonTable;
