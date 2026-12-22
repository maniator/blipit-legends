import * as React from "react";

import LineScore from "@feat/gameplay/components/LineScore";
import { useGamePlace } from "@feat/gameplay/context/gamePlace";
import { useGameContext } from "@feat/gameplay/context/index";

import { playerOfTheGame } from "../playerOfTheGame";
import { QuietButton, TextButton } from "../shared.styles";
import { Actions, Card, Heading, Star } from "./styles";

type Props = {
  onNewGame?: () => void;
  isCommitting: boolean;
  onHide: () => void;
};

const FinalCard: React.FunctionComponent<Props> = ({ onNewGame, isCommitting, onHide }) => {
  const state = useGameContext();
  const { leadsTo } = useGamePlace();
  const [away, home] = state.score;
  const winner = away > home ? 0 : 1;
  const star = playerOfTheGame(state);
  return (
    <Card aria-label="Final score" data-testid="broadcast-final">
      <Heading>
        {state.teamLabels[winner]} win, {Math.max(away, home)}-{Math.min(away, home)}
      </Heading>
      <LineScore />
      {star && (
        <Star>
          Player of the game: <strong>{star.name}</strong>, {star.line}
        </Star>
      )}
      <Actions>
        {onNewGame && (
          <TextButton type="button" onClick={onNewGame} disabled={isCommitting}>
            {isCommitting ? "Saving…" : leadsTo === "schedule" ? "Back to schedule" : "New game"}
          </TextButton>
        )}
        <QuietButton type="button" onClick={onHide}>
          Hide
        </QuietButton>
      </Actions>
    </Card>
  );
};

export default FinalCard;
