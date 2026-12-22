import * as React from "react";

import { useTellNoGame } from "@feat/gameplay/hooks/useTellGameMoment";
import type { LeagueGame } from "@feat/leagues/utils/leagueGame";
import type { StarterChoice } from "@feat/leagues/utils/starterChoices";
import Icon from "@shared/components/Icon";
import { BackBtn, PageContainer, PageHeader } from "@shared/components/PageLayout/styles";
import { useNavigate } from "react-router";

import type { LeagueGameLocationState } from "@storage/types";

import StarterPicker from "./StarterPicker";
import { ChoiceRow, NoticeButton, NoticeText, NoticeTitle } from "./styles";

type Choice = NonNullable<LeagueGameLocationState>["choice"];

interface Props {
  /** Null when the game could not be opened. */
  game: LeagueGame | null;
  seasonId: string | null;
  /** Who can start for the player's team. Empty when there is nothing to choose. */
  starters?: StarterChoice[];
  onChoose?: (choice: Choice, starterId: string | null) => void;
}

const describe = (game: LeagueGame | null): { title: string; text: string } => {
  if (game === null) {
    return {
      title: "This game can't be opened",
      text: "Something went wrong, or one of its teams has no players any more. You can still simulate the game from the season page.",
    };
  }
  if (game.status === "unknown") {
    return {
      title: "Game not found",
      text: "Seasons are stored on the device they were started on, so a link to a league game only works there.",
    };
  }
  const { awayName, homeName, finalGame } = game;
  const inFinal = finalGame === null ? "" : ` Game ${finalGame} of the final.`;
  switch (game.status) {
    case "finished":
      return {
        title: `${awayName} ${game.awayScore}, ${homeName} ${game.homeScore}`,
        text: finalGame
          ? `Final score.${inFinal}`
          : "Final score. This game has been played and counts in the standings.",
      };
    case "season_over":
      return {
        title: `${awayName} @ ${homeName}`,
        text: "This season has ended, so the game won't be played.",
      };
    case "not_yet":
      return {
        title: `${awayName} @ ${homeName}`,
        text: finalGame
          ? "The game of the final before this one hasn't been played yet."
          : `This game is on day ${game.day}, and the season hasn't got there yet.`,
      };
    case "open":
      return {
        title: `${awayName} @ ${homeName}`,
        text: `This game hasn't been played yet.${inFinal}`,
      };
  }
};

const NO_STARTERS: StarterChoice[] = [];

/** Shown at a league game's address when there is no game to continue there. */
const LeagueGameNotice: React.FunctionComponent<Props> = ({
  game,
  seasonId,
  starters = NO_STARTERS,
  onChoose,
}) => {
  const navigate = useNavigate();
  useTellNoGame();
  const { title, text } = describe(game);
  const goBack = () => navigate(seasonId ? `/leagues/${seasonId}/schedule` : "/leagues");
  const isOpen = game?.status === "open";
  const [starterId, setStarterId] = React.useState(
    () => starters.find(({ isNext }) => isNext)?.id ?? null,
  );

  // The page replaces a loading message, which a screen reader has just read.
  const titleRef = React.useRef<HTMLHeadingElement>(null);
  React.useEffect(() => titleRef.current?.focus(), []);

  return (
    <PageContainer data-testid="league-game-notice">
      <PageHeader>
        <BackBtn type="button" onClick={goBack}>
          {seasonId ? "← Schedule" : "← Leagues"}
        </BackBtn>
      </PageHeader>
      <NoticeTitle ref={titleRef} tabIndex={-1}>
        {title}
      </NoticeTitle>
      <NoticeText>{text}</NoticeText>
      {isOpen && starters.length > 0 && (
        <StarterPicker starters={starters} chosenId={starterId} onChange={setStarterId} />
      )}
      <ChoiceRow>
        {isOpen && game.playersSide !== null && (
          <NoticeButton type="button" $primary onClick={() => onChoose?.("manage", starterId)}>
            <Icon name="play" /> Play in Manager Mode
          </NoticeButton>
        )}
        {isOpen && (
          <NoticeButton
            type="button"
            $primary={game.playersSide === null}
            onClick={() => onChoose?.("watch", starterId)}
          >
            <Icon name="watch" /> Watch
          </NoticeButton>
        )}
        {!isOpen && (
          <NoticeButton type="button" $primary onClick={goBack}>
            {seasonId ? "Go to the schedule" : "Go to Leagues"}
          </NoticeButton>
        )}
      </ChoiceRow>
    </PageContainer>
  );
};

export default LeagueGameNotice;
