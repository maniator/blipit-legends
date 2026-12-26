import * as React from "react";

import TeamLogo from "@feat/teamLogos/components/TeamLogo";

import type { BoardPlayer, GraphicBoard } from "../graphics/graphic";
import { SrOnly } from "../shared.styles";
import type { TeamPair } from "../teamInk";
import { inkOn } from "../teamInk";
import {
  Chip,
  Innings,
  Lead,
  Name,
  Note,
  Player,
  Players,
  Starter,
  TeamRow,
  TeamRows,
  Total,
  When,
} from "./board.styles";

type Props = {
  board: GraphicBoard;
  teams: TeamPair;
  /** The whole graphic in words, for screen readers. */
  summary: string;
};

const SIDES = [0, 1] as const;
/** As many as fit in one column. The announcers read the order in the same threes. */
const ROWS = 3;

const TeamChip: React.FunctionComponent<{ team: 0 | 1; teams: TeamPair }> = ({ team, teams }) => (
  <Chip $color={teams[team].primary} $ink={inkOn(teams[team].primary)}>
    {teams[team].abbreviation}
  </Chip>
);

const PlayerRow: React.FunctionComponent<{ player: BoardPlayer; read: boolean }> = ({
  player,
  read,
}) => (
  <Player $read={read}>
    <Lead>{player.lead}</Lead>
    <Name>{player.name}</Name>
    {player.note && <Note>{player.note}</Note>}
  </Player>
);

/** The graphics that are small tables: line score, due up, lineups and the opening title. */
const Board: React.FunctionComponent<Props> = ({ board, teams, summary }) => {
  if (board.type === "teams")
    return (
      <TeamRows>
        <SrOnly>{summary}</SrOnly>
        {SIDES.map((team) => (
          <TeamRow key={team}>
            <TeamLogo team={teams[team].logo} size={26} />
            <TeamChip team={team} teams={teams} />
            <Name>{board.teams[team].lead}</Name>
            <Starter>
              <Lead>SP</Lead> {board.teams[team].name}
              {board.teams[team].note && <Note>{board.teams[team].note}</Note>}
            </Starter>
          </TeamRow>
        ))}
      </TeamRows>
    );

  if (board.type === "innings")
    return (
      <Innings>
        <caption>{summary}</caption>
        <thead>
          <tr>
            <When aria-hidden>{board.when}</When>
            {board.innings.map((inning) => (
              <th key={inning} scope="col" data-long={inning > 9 || undefined}>
                {inning}
              </th>
            ))}
            <Total as="th" scope="col">
              R
            </Total>
            <Total as="th" scope="col">
              H
            </Total>
          </tr>
        </thead>
        <tbody>
          {SIDES.map((team) => (
            <tr key={team}>
              <th scope="row">
                <TeamChip team={team} teams={teams} />
              </th>
              {board.innings.map((inning, i) => (
                <td key={inning}>{board.runs[team][i]}</td>
              ))}
              <Total>{board.totals[team].runs}</Total>
              <Total>{board.totals[team].hits}</Total>
            </tr>
          ))}
        </tbody>
      </Innings>
    );

  const reading = board.type === "lineup" ? board.reading : null;
  return (
    <Players
      $grid={board.type === "lineup"}
      $turns={reading !== null}
      aria-label={summary}
      data-reading={reading ?? undefined}
    >
      {board.players.map((player, i) => (
        <PlayerRow
          key={i}
          player={player}
          read={reading === null || Math.floor(i / ROWS) === reading}
        />
      ))}
    </Players>
  );
};

export default Board;
