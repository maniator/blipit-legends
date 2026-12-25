import * as React from "react";

import { FULL_ROSTER_SIZE } from "@blipit/league";
import { customTeamToDisplayName } from "@feat/customTeams/adapters/customTeamAdapter";
import { shortRosterText } from "@feat/customTeams/shortRoster";
import TeamLogo from "@feat/teamLogos/components/TeamLogo";
import ConfirmWindow from "@shared/components/ConfirmWindow";

import type { TeamWithRoster } from "@storage/types";

import { readDraft } from "../../components/CustomTeamEditor/keptDraft";
import {
  ActionBtn,
  DraftNote,
  ErrorMessage,
  ShortRow,
  TeamActions,
  TeamInfo,
  TeamListItemCard,
  TeamMeta,
  TeamName,
} from "./styles";

/** The id of the button that opens a team's editor, to give focus back to it. */
export const editButtonId = (teamId: string): string => `edit-team-${teamId}`;

type Props = {
  team: TeamWithRoster;
  /** Why the last attempt to delete or fill this team failed. */
  deleteError?: string;
  onCareerStats: (id: string) => void;
  onEdit: (id: string) => void;
  onDelete: (id: string) => void;
  onExport: (id: string) => void;
  /** Brings in the players that a short team is missing. */
  onFill: (id: string) => Promise<void>;
};

const TeamListItem: React.FunctionComponent<Props> = ({
  team,
  deleteError,
  onCareerStats,
  onEdit,
  onDelete,
  onExport,
  onFill,
}) => {
  const displayName = customTeamToDisplayName(team);
  const lineupCount = team.roster.lineup.length;
  const pitcherCount = team.roster.pitchers.length;
  const benchCount = team.roster.bench?.length ?? 0;

  const [asking, setAsking] = React.useState(false);
  const [filling, setFilling] = React.useState(false);
  const short = shortRosterText(team.roster);
  const hasDraft = readDraft(team.id, team.updatedAt) !== null;

  return (
    <TeamListItemCard data-testid="custom-team-list-item">
      <TeamLogo team={team} size={48} />
      <TeamInfo>
        <TeamName>{displayName}</TeamName>
        <TeamMeta>
          {lineupCount} batters · {pitcherCount} pitchers · {benchCount} bench
        </TeamMeta>
        {short && (
          <ShortRow>
            <span>{short}</span>
            {/* Unsaved changes belong to the roster as it is, so those are for the editor. */}
            {!hasDraft && (
              <ActionBtn
                type="button"
                aria-label={`Fill ${displayName} to ${FULL_ROSTER_SIZE}`}
                disabled={filling}
                onClick={() => {
                  setFilling(true);
                  void onFill(team.id).finally(() => setFilling(false));
                }}
                data-testid="custom-team-fill-button"
              >
                Fill to {FULL_ROSTER_SIZE}
              </ActionBtn>
            )}
          </ShortRow>
        )}
        {hasDraft && <DraftNote>Has changes you haven’t saved</DraftNote>}
        {deleteError && (
          <ErrorMessage role="alert" data-testid="delete-team-error">
            {deleteError}
          </ErrorMessage>
        )}
      </TeamInfo>
      <TeamActions>
        <ActionBtn
          type="button"
          aria-label={`Career Stats of ${displayName}`}
          onClick={() => onCareerStats(team.id)}
          data-testid="custom-team-career-stats-button"
        >
          Career Stats
        </ActionBtn>
        <ActionBtn
          id={editButtonId(team.id)}
          type="button"
          aria-label={`Edit ${displayName}`}
          onClick={() => onEdit(team.id)}
          data-testid="custom-team-edit-button"
        >
          Edit
        </ActionBtn>
        <ActionBtn
          type="button"
          aria-label={`Export ${displayName}`}
          onClick={() => onExport(team.id)}
          data-testid="export-team-button"
        >
          Export
        </ActionBtn>
        <ActionBtn
          type="button"
          $danger
          aria-label={`Delete ${displayName}`}
          onClick={() => setAsking(true)}
          data-testid="custom-team-delete-button"
        >
          Delete
        </ActionBtn>
      </TeamActions>
      {asking && (
        <ConfirmWindow
          title={`Delete ${displayName}?`}
          goAhead="Delete"
          onClose={() => setAsking(false)}
          onGoAhead={() => {
            setAsking(false);
            onDelete(team.id);
          }}
        >
          Its players go with it. This can’t be undone.
        </ConfirmWindow>
      )}
    </TeamListItemCard>
  );
};

export default TeamListItem;
