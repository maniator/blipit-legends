import * as React from "react";

import TeamLogo from "@feat/teamLogos/components/TeamLogo";
import type { TeamWithLogo } from "@feat/teamLogos/logoTeam";
import { teamColorsOf } from "@shared/utils/teamColors";

import { Basics, Card, CardHead, CardMessage, Fact, Name, Number, Who } from "./styles";

export interface CardPlayer {
  name: string;
  number?: number;
  teamName?: string;
  /** Such as "SS" or "SP". */
  position?: string;
  handedness?: "R" | "L" | "S";
  role: "batter" | "pitcher" | null;
}

type Props = {
  player: CardPlayer;
  team: TeamWithLogo | null | undefined;
  /** Stands where the team's logo is otherwise. */
  portrait?: React.ReactNode;
  fact: string | null;
  /** Shown in place of numbers while there are none. */
  message?: string;
  children?: React.ReactNode;
};

const HANDS = { R: "right", L: "left", S: "both ways" };

/** The back of a baseball card: who the player is, the record, and a line worth telling. */
const CareerCard: React.FunctionComponent<Props> = ({
  player: { name, number, teamName, position, handedness, role },
  team,
  portrait,
  fact,
  message,
  children,
}) => (
  <Card
    $color={team ? teamColorsOf(team).primary : "transparent"}
    aria-label="Player card"
    data-testid="player-card"
  >
    <CardHead>
      {number !== undefined && <Number data-testid="shirt-number">{number}</Number>}
      <Who>
        <Name>{name}</Name>
        {teamName && <Basics>{teamName}</Basics>}
        {(position || handedness) && (
          <Basics>
            {position && <span>{position}</span>}
            {position && handedness && " · "}
            {handedness && (
              <span>
                {role === "pitcher" ? "Throws" : "Bats"} {HANDS[handedness]}
              </span>
            )}
          </Basics>
        )}
      </Who>
      {portrait ?? (team && <TeamLogo team={team} size={72} />)}
    </CardHead>
    {message && <CardMessage>{message}</CardMessage>}
    {children}
    {fact && (
      <Fact>
        <strong>Did you know?</strong> {fact}
      </Fact>
    )}
  </Card>
);

export default CareerCard;
