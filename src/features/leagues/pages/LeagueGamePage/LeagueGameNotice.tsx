import * as React from "react";

import { useTellNoGame } from "@feat/gameplay/hooks/useTellGameMoment";
import type { LeagueGame } from "@feat/leagues/utils/leagueGame";
import { isTheFinal } from "@feat/leagues/utils/playoffNames";
import type { StarterChoice } from "@feat/leagues/utils/starterChoices";
import Icon from "@shared/components/Icon";
import { BackBtn, PageContainer, PageHeader } from "@shared/components/PageLayout/styles";
import { leagueSchedulePath } from "@shared/utils/gamePath";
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
  /** What the player pressed to get here. Only the starter is still open then. */
  choice?: Choice | null;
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
  const { awayName, homeName, playoff } = game;
  const inPlayoffs = playoff && `${playoff.name}. ${playoff.story}`;
  switch (game.status) {
    case "finished":
      return {
        title: `${awayName} ${game.awayScore}, ${homeName} ${game.homeScore}`,
        text: inPlayoffs ?? "Final score. This game has been played and counts in the standings.",
      };
    case "season_over":
      return {
        title: `${awayName} @ ${homeName}`,
        text: "This season has ended, so the game won't be played.",
      };
    case "not_yet":
      return {
        title: `${awayName} @ ${homeName}`,
        text: playoff
          ? "A playoff game that comes before this one hasn't been played yet."
          : `This game is on day ${game.day}, and the season hasn't got there yet.`,
      };
    case "open":
      return {
        title: `${awayName} @ ${homeName}`,
        text: inPlayoffs ?? "This game hasn't been played yet.",
      };
  }
};

const NO_STARTERS: StarterChoice[] = [];

/** Shown at a league game's address when there is no game to continue there. */
const LeagueGameNotice: React.FunctionComponent<Props> = ({
  game,
  seasonId,
  starters = NO_STARTERS,
  choice = null,
  onChoose,
}) => {
  const navigate = useNavigate();
  useTellNoGame();
  const { title, text } = describe(game);
  const matchup = game?.status === "unknown" ? null : game;
  const playoff = matchup?.playoff;
  const place = playoff && (isTheFinal(playoff.round) ? "final" : "playoffs");
  const back = !seasonId
    ? { to: "/leagues", label: "← Leagues", action: "Go to Leagues" }
    : place
      ? { to: `/leagues/${seasonId}`, label: `← The ${place}`, action: `Go to the ${place}` }
      : {
          to: leagueSchedulePath(seasonId, matchup?.day),
          label: "← Schedule",
          action: "Go to the schedule",
        };
  const goBack = () => navigate(back.to);
  const isOpen = game?.status === "open";
  const mayManage = isOpen && game.playersSide !== null;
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
          {back.label}
        </BackBtn>
      </PageHeader>
      <NoticeTitle ref={titleRef} tabIndex={-1}>
        {title}
      </NoticeTitle>
      <NoticeText>{text}</NoticeText>
      {isOpen && playoff && starters.length > 0 && (
        <StarterPicker
          starters={starters}
          game={playoff.number}
          bestOf={playoff.bestOf}
          chosenId={starterId}
          onChange={setStarterId}
        />
      )}
      <ChoiceRow>
        {mayManage && choice !== "watch" && (
          <NoticeButton type="button" $primary onClick={() => onChoose?.("manage", starterId)}>
            <Icon name="play" /> Play in Manager Mode
          </NoticeButton>
        )}
        {isOpen && !(mayManage && choice === "manage") && (
          <NoticeButton
            type="button"
            $primary={!mayManage || choice === "watch"}
            onClick={() => onChoose?.("watch", starterId)}
          >
            <Icon name="watch" /> Watch
          </NoticeButton>
        )}
        {!isOpen && (
          <NoticeButton type="button" $primary onClick={goBack}>
            {back.action}
          </NoticeButton>
        )}
      </ChoiceRow>
    </PageContainer>
  );
};

export default LeagueGameNotice;
