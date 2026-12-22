import * as React from "react";

import type { CardRow, CardRows } from "@feat/careerStats/utils/cardRows";
import type { StatColumn } from "@feat/careerStats/utils/statColumns";

import {
  AllSeasonsButton,
  CardTable,
  CareerRow,
  Extras,
  ExtrasTitle,
  ExtraTd,
  ExtraTh,
  LeagueBand,
  RowButton,
  RowNote,
  StatRow,
  TableScroll,
} from "./styles";

/** A card with more seasons than this shows the last few first. */
const MOST_SEASONS = 8;
const LAST_SEASONS = 5;

type Props<Totals> = {
  caption: string;
  columns: StatColumn<Totals>[];
  rows: CardRows<Totals>;
  chosenKey: string;
  onChoose: (key: string) => void;
};

/** One line for each season, the career line, and what doesn't count toward it. */
const StatTable = <Totals,>({
  caption,
  columns,
  rows: { leagues, older, career, others },
  chosenKey,
  onChoose,
}: Props<Totals>): React.ReactElement => {
  const [isOpen, setIsOpen] = React.useState(false);
  const seasonCount = leagues.reduce((count, { rows }) => count + rows.length, 0);
  const canFold = seasonCount > MOST_SEASONS;
  const isChosenOld = leagues
    .flatMap(({ rows }) => rows)
    .slice(0, -LAST_SEASONS)
    .some(({ part }) => part.key === chosenKey);
  const hidden = !canFold || isOpen || isChosenOld ? 0 : seasonCount - LAST_SEASONS;
  // The older ones come first.
  let toSkip = hidden;
  const shownLeagues = leagues
    .map((league) => {
      const rows = league.rows.slice(toSkip);
      toSkip = Math.max(0, toSkip - league.rows.length);
      return { ...league, rows };
    })
    .filter(({ rows }) => rows.length > 0);

  const rowOf = ({ part, totals }: CardRow<Totals>, Tr = StatRow) => (
    <Tr key={part.key} $chosen={part.key === chosenKey}>
      <th scope="row">
        <RowButton
          type="button"
          aria-pressed={part.key === chosenKey}
          aria-label={[part.label === "Career" ? "Career" : part.fullName, part.note]
            .filter(Boolean)
            .join(", ")}
          onClick={() => onChoose(part.key)}
        >
          {part.label}
          {part.note && <RowNote>{part.note}</RowNote>}
        </RowButton>
      </th>
      {columns.map(({ short, isExtra, value }) => {
        const Cell = isExtra ? ExtraTd : "td";
        return <Cell key={short}>{value(totals)}</Cell>;
      })}
    </Tr>
  );

  const allRows = [...leagues.flatMap(({ rows }) => rows), older, career, ...others];
  const main = allRows.find((row) => row?.part.key === chosenKey) ?? career ?? others[0];
  return (
    <>
      {canFold && !isChosenOld && (
        <AllSeasonsButton type="button" aria-expanded={isOpen} onClick={() => setIsOpen(!isOpen)}>
          {isOpen ? "Show only the last seasons" : `Show all ${seasonCount} seasons`}
        </AllSeasonsButton>
      )}
      <TableScroll role="region" aria-label={caption} tabIndex={0}>
        <CardTable aria-label={caption}>
          <thead>
            <tr>
              <th scope="col">Season</th>
              {columns.map(({ short, name, isExtra }) => {
                const Cell = isExtra ? ExtraTh : "th";
                return (
                  <Cell key={short} scope="col" aria-label={name} title={name}>
                    {short}
                  </Cell>
                );
              })}
            </tr>
          </thead>
          {shownLeagues.map(({ key, name, rows }) => (
            <tbody key={key}>
              <LeagueBand>
                <th scope="rowgroup" colSpan={columns.length + 1}>
                  {name}
                </th>
              </LeagueBand>
              {rows.map((row) => rowOf(row))}
            </tbody>
          ))}
          <tbody>
            {older && rowOf(older)}
            {career && rowOf(career, CareerRow)}
            {others.map((row) => rowOf(row))}
          </tbody>
        </CardTable>
      </TableScroll>
      {main && (
        <>
          <ExtrasTitle>
            Also in {main.part.label === "Career" ? "the career" : main.part.fullName}
          </ExtrasTitle>
          <Extras>
            {columns
              .filter(({ isExtra }) => isExtra)
              .map(({ short, name, value }) => (
                <div key={short}>
                  <dt aria-label={name}>{short}</dt>
                  <dd>{value(main.totals)}</dd>
                </div>
              ))}
          </Extras>
        </>
      )}
    </>
  );
};

export default StatTable;
