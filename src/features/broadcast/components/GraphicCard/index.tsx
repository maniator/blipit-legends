import * as React from "react";

import type { BroadcastGraphic } from "../graphics/graphic";
import type { TeamPair } from "../teamInk";
import { inkOn } from "../teamInk";
import {
  Body,
  Card,
  Detail,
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

/** Lower-third graphic for a pitch, play, matchup, substitution or inning break. */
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
        </TeamBand>
      )}
      <Body>
        <Title $large={graphic.kind === "homerun"}>{graphic.title}</Title>
        {graphic.detail && <Detail>{graphic.detail}</Detail>}
        {graphic.people.length > 0 && (
          <People>
            {graphic.people.map((person) => (
              <Person key={`${person.role}-${person.name}`}>
                <PersonRole>{person.role}</PersonRole>
                <strong>{person.name}</strong>
                {person.line && <PersonLine>{person.line}</PersonLine>}
                {person.last && <PersonLine>Last time up: {person.last}</PersonLine>}
              </Person>
            ))}
          </People>
        )}
      </Body>
    </Card>
  );
};

export default GraphicCard;
