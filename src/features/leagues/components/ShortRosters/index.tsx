import * as React from "react";

import { canPlay } from "@feat/customTeams/shortRoster";
import { CustomTeamStore } from "@feat/customTeams/storage/customTeamStore";
import { fillTeam } from "@feat/customTeams/storage/fillTeam";
import { problemText } from "@feat/space/problemText";
import { Actions, Body, Title, Window } from "@shared/components/ConfirmWindow/styles";
import { useQuestionWindow } from "@shared/components/ConfirmWindow/useQuestionWindow";
import Icon from "@shared/components/Icon";

import { type LeagueRoster, leagueRosters, needsPlayers } from "./leagueRosters";
import { shortRostersText } from "./shortRostersText";
import { CloseButton, FillButton, PlainButton, SmallPrint, Text, Top } from "./styles";
import TeamsToFill, { editLinkId, hasUnsavedChanges } from "./TeamsToFill";

type Props = {
  /** All teams of the season that is about to start, at least one of them short. */
  teams: readonly LeagueRoster[];
  /** What starts the season, such as "Play season 2". */
  goAhead: string;
  onGoAhead: () => void;
  /** The way out. Nothing starts, and teams that were filled stay so. */
  onClose: () => void;
};

/** Offers, before a season starts, to call up the players its teams are missing. */
const ShortRosters: React.FunctionComponent<Props> = ({
  teams: teamsAtFirst,
  goAhead,
  onGoAhead,
  onClose,
}) => {
  const { windowProps, focusRef, unlessTooSoon } = useQuestionWindow(onClose);
  const id = React.useId();
  const [teams, setTeams] = React.useState(teamsAtFirst);
  const [isChoosing, setIsChoosing] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [problems, setProblems] = React.useState<Record<string, string>>({});
  // They stay in the list once they are filled, so that nothing jumps under the finger.
  const listed = teamsAtFirst.flatMap(({ id: teamId }, i) =>
    needsPlayers(teamsAtFirst[i]) ? teams.filter((team) => team.id === teamId) : [],
  );
  const cannotStart = teams.some(({ roster }) => !canPlay(roster));

  // What was pressed goes away with its view, and the focus must not go with it.
  const wasChoosing = React.useRef(isChoosing);
  React.useEffect(() => {
    if (wasChoosing.current === isChoosing) return;
    wasChoosing.current = isChoosing;
    focusRef.current?.focus();
  }, [isChoosing, focusRef]);

  /** @returns The teams as they are afterwards. */
  const fill = async (toFill: readonly LeagueRoster[]) => {
    setBusy(true);
    const failed: Record<string, string> = {};
    for (const team of toFill) {
      try {
        await fillTeam(CustomTeamStore, team.id);
      } catch (err) {
        failed[team.id] = problemText(err, "Something went wrong. Please try again.");
      }
    }
    const filled = await leagueRosters(teams.map((team) => team.id)).catch(() => []);
    const now = filled.length > 0 ? filled : teams;
    setTeams(now);
    setProblems(failed);
    setBusy(false);
    return now;
  };

  const fillOne = async (team: LeagueRoster) => {
    await fill([team]);
    document.getElementById(editLinkId(team.id))?.focus();
  };

  const fillEvery = async () => {
    const short = teams.filter((team) => needsPlayers(team) && !hasUnsavedChanges(team));
    if ((await fill(short)).some(needsPlayers)) setIsChoosing(true);
    else onGoAhead();
  };

  return (
    <Window
      {...windowProps}
      role="alertdialog"
      aria-labelledby={`${id}-title`}
      aria-describedby={`${id}-body`}
      aria-busy={busy}
      data-testid="short-rosters"
    >
      <Body>
        <Top>
          <Title id={`${id}-title`}>Some rosters are short</Title>
          <CloseButton ref={focusRef} type="button" onClick={onClose} aria-label="Close">
            <Icon name="close" />
          </CloseButton>
        </Top>
        <div id={`${id}-body`}>
          {isChoosing ? (
            <TeamsToFill
              teams={listed}
              problems={problems}
              busy={busy}
              onFill={(team) => void fillOne(team)}
            />
          ) : (
            shortRostersText(teams).map((text) => <Text key={text}>{text}</Text>)
          )}
          <SmallPrint>
            Everyone you have now stays. The new players join your saved teams too.
          </SmallPrint>
        </div>
      </Body>
      {isChoosing ? (
        <Actions>
          {teams.some(needsPlayers) && (
            <PlainButton type="button" onClick={() => setIsChoosing(false)} disabled={busy}>
              Back
            </PlainButton>
          )}
          <FillButton type="button" onClick={onGoAhead} disabled={busy || cannotStart}>
            {goAhead}
          </FillButton>
        </Actions>
      ) : (
        <Actions>
          {!cannotStart && (
            <PlainButton type="button" onClick={unlessTooSoon(onGoAhead)} disabled={busy}>
              Play as is
            </PlainButton>
          )}
          <PlainButton
            type="button"
            onClick={unlessTooSoon(() => setIsChoosing(true))}
            disabled={busy}
          >
            Choose by team
          </PlainButton>
          <FillButton type="button" onClick={unlessTooSoon(() => void fillEvery())} disabled={busy}>
            {busy ? "Filling…" : "Fill every roster"}
          </FillButton>
        </Actions>
      )}
    </Window>
  );
};

export default ShortRosters;
