import * as React from "react";

import { readDraft } from "@feat/customTeams/components/CustomTeamEditor/keptDraft";

import { type LeagueRoster, needsPlayers } from "./leagueRosters";
import { needsText } from "./shortRostersText";
import {
  EditLink,
  Name,
  Needs,
  PlainButton,
  Problem,
  Team,
  TeamButtons,
  Teams,
  Words,
} from "./styles";

type Props = {
  teams: readonly LeagueRoster[];
  /** Why the last try to fill a team failed, by team id. */
  problems: Readonly<Record<string, string>>;
  busy: boolean;
  onFill: (team: LeagueRoster) => void;
};

/** A team whose page has unsaved changes is filled there, or they would be lost. */
export const hasUnsavedChanges = ({ id, updatedAt }: LeagueRoster): boolean =>
  readDraft(id, updatedAt) !== null;

/** Where the focus goes once a team is filled, because the button for that is gone. */
export const editLinkId = (teamId: string): string => `short-team-edit-${teamId}`;

/** Each short team, what it needs, and two ways to get it. */
const TeamsToFill: React.FunctionComponent<Props> = ({ teams, problems, busy, onFill }) => (
  <Teams>
    {teams.map((team) => {
      const isShort = needsPlayers(team);
      const hasDraft = isShort && hasUnsavedChanges(team);
      return (
        <Team key={team.id} data-testid="short-team">
          <Words>
            <Name>{team.name}</Name>
            <Needs role="status">{needsText(team) ?? "Has all 26 players"}</Needs>
            {hasDraft && <Needs>Has changes you haven’t saved</Needs>}
            {problems[team.id] && <Problem>{problems[team.id]}</Problem>}
          </Words>
          <TeamButtons>
            {isShort && !hasDraft && (
              <PlainButton
                type="button"
                aria-label={`Fill ${team.name} to 26`}
                onClick={() => onFill(team)}
                disabled={busy}
              >
                Fill to 26
              </PlainButton>
            )}
            <EditLink
              id={editLinkId(team.id)}
              to={`/teams/${team.id}/edit`}
              aria-label={`Edit ${team.name}`}
            >
              Edit
            </EditLink>
          </TeamButtons>
        </Team>
      );
    })}
  </Teams>
);

export default TeamsToFill;
