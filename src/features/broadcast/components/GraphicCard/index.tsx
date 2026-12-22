import * as React from "react";

import type { BroadcastGraphic } from "../graphics/graphic";
import type { TeamPair } from "../teamInk";
import { inkOn } from "../teamInk";
import Board from "./Board";
import {
  BandNote,
  Body,
  Card,
  Detail,
  Headline,
  People,
  Person,
  PersonLine,
  PersonRole,
  TeamBand,
  Title,
} from "./styles";

type Props = {
  graphic: BroadcastGraphic;
  teams: TeamPair;
  reducedMotion: boolean;
};

/** Slim lower-third graphic for a pitch, play, matchup, substitution or inning break. */
const GraphicCard: React.FunctionComponent<Props> = ({ graphic, teams, reducedMotion }) => {
  const look = graphic.team === null ? null : teams[graphic.team];
  return (
    <Card
      key={graphic.id}
      $still={reducedMotion}
      data-testid="broadcast-graphic"
      data-kind={graphic.kind}
    >
      {look && (
        <TeamBand $color={look.primary} $ink={inkOn(look.primary)}>
          {look.abbreviation}
          {graphic.board && <BandNote>{graphic.title}</BandNote>}
        </TeamBand>
      )}
      {graphic.board ? (
        <Board board={graphic.board} teams={teams} summary={graphic.detail ?? graphic.title} />
      ) : (
        <Body>
          <Headline>
            <Title $large={graphic.kind === "homerun"}>{graphic.title}</Title>
            {graphic.detail && <Detail>{graphic.detail}</Detail>}
          </Headline>
          {graphic.people.length > 0 && (
            <People>
              {graphic.people.map((person) => (
                <Person key={`${person.role}-${person.name}`}>
                  <PersonRole>{person.role}</PersonRole>
                  <strong>{person.name}</strong>
                  {person.line && <PersonLine>{person.line}</PersonLine>}
                </Person>
              ))}
            </People>
          )}
        </Body>
      )}
    </Card>
  );
};

export default GraphicCard;
