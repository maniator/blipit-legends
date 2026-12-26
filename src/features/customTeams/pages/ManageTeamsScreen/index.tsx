import * as React from "react";

import { SrOnly } from "@blipit/broadcast/components/shared.styles";
import { rosterSize } from "@blipit/league";
import { customTeamToDisplayName } from "@feat/customTeams/adapters/customTeamAdapter";
import { CustomTeamStore } from "@feat/customTeams/storage/customTeamStore";
import { CustomTeamLockedError } from "@feat/customTeams/storage/errors";
import { fillTeam } from "@feat/customTeams/storage/fillTeam";
import { problemText } from "@feat/space/problemText";
import Welcome from "@shared/components/EmptyState";
import Icon from "@shared/components/Icon";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";
import { useLocation, useNavigate, useParams } from "react-router";

import { isOutOfSpace } from "@storage/deviceSpace";

import CustomTeamEditor from "../../components/CustomTeamEditor";
import { readDraft } from "../../components/CustomTeamEditor/keptDraft";
import {
  BackBtn,
  CreateBtn,
  EditorLoading,
  EditorShell,
  EditorShellHeader,
  EmptyState,
  InfoBanner,
  ManageTeamsActionBtn,
  NotFoundMsg,
  PlayRow,
  ScreenContainer,
  ScreenHeader,
  ScreenTitle,
  SuccessMessage,
  TeamList,
  TeamListLink,
  TeamPages,
  TeamSearch,
} from "./styles";
import TeamListItem, { editButtonId } from "./TeamListItem";

/** How the list was reached, kept with its place in the browser's history. */
type ListState = {
  savedTeamId?: string;
  /** The id of what gets focus after leaving the editor. */
  returnTo?: string;
};

const PAGE_SIZE = 8;
const TITLE_ID = "manage-teams-title";
const SAVED_ID = "team-saved";
const CREATE_ID = "create-team";

type Props = {
  onBack: () => void;
  /** When true, shows a non-blocking info banner that edits won't affect the current game. */
  hasActiveGame?: boolean;
};

const ManageTeamsScreen: React.FunctionComponent<Props> = ({ onBack, hasActiveGame }) => {
  const { teams, loading, deleteTeam, refresh } = useCustomTeams();
  const navigate = useNavigate();
  const { teamId } = useParams<{ teamId: string }>();
  const location = useLocation();
  const { savedTeamId, returnTo } = (location.state ?? {}) as ListState;
  const [deleteError, setDeleteError] = React.useState<{ teamId: string; message: string } | null>(
    null,
  );
  const [deletedName, setDeletedName] = React.useState("");
  const [filledText, setFilledText] = React.useState("");
  const [query, setQuery] = React.useState("");
  const [page, setPage] = React.useState<number | null>(null);
  const search = query.trim().toLocaleLowerCase();
  const matches = search
    ? teams.filter((team) =>
        `${customTeamToDisplayName(team)} ${team.abbreviation}`
          .toLocaleLowerCase()
          .includes(search),
      )
    : teams;
  const targetIndex = matches.findIndex(
    (team) => editButtonId(team.id) === returnTo || team.id === savedTeamId,
  );
  const lastPage = Math.max(0, Math.ceil(matches.length / PAGE_SIZE) - 1);
  const current = Math.min(page ?? Math.max(0, Math.floor(targetIndex / PAGE_SIZE)), lastPage);
  const visible = matches.slice(current * PAGE_SIZE, (current + 1) * PAGE_SIZE);

  /** Who gets focus once a deleted team is off the page. */
  const afterDelete = React.useRef<{ gone: string; next: string } | null>(null);
  React.useEffect(() => {
    const { gone, next } = afterDelete.current ?? {};
    if (!next || teams.some(({ id }) => id === gone)) return;
    afterDelete.current = null;
    document.getElementById(next)?.focus();
  }, [teams]);

  const handleDeleteTeam = async (id: string) => {
    setDeleteError(null);
    setDeletedName("");
    const at = teams.findIndex((team) => team.id === id);
    const filtered = matches.findIndex((team) => team.id === id);
    const neighbor = matches[filtered + 1] ?? matches[filtered - 1];
    try {
      await deleteTeam(id);
      afterDelete.current = { gone: id, next: neighbor ? editButtonId(neighbor.id) : TITLE_ID };
      setDeletedName(customTeamToDisplayName(teams[at]));
      // Clear this so a later deletion can announce the name again.
      if (id === savedTeamId) navigate("/teams", { replace: true });
    } catch (err) {
      setDeleteError({
        teamId: id,
        message:
          err instanceof CustomTeamLockedError
            ? err.message
            : isOutOfSpace(err)
              ? problemText(err, "")
              : "Failed to delete team. Please try again.",
      });
    }
  };

  const handleFillTeam = async (id: string) => {
    setDeleteError(null);
    setFilledText("");
    const team = teams.find((one) => one.id === id);
    try {
      const joined = await fillTeam(CustomTeamStore, id);
      if (team) {
        const newcomers = joined === 1 ? "1 of them is new" : `${joined} of them are new`;
        setFilledText(
          `${customTeamToDisplayName(team)} now has ${rosterSize(team.roster) + joined} players, and ${newcomers}.`,
        );
      }
      // The button that was pressed goes away with the gap it filled.
      document.getElementById(editButtonId(id))?.focus();
      refresh();
    } catch (err) {
      const message =
        err instanceof CustomTeamLockedError
          ? err.message
          : problemText(err, "Failed to fill the team. Please try again.");
      setDeleteError({ teamId: id, message });
    }
  };

  const isCreating = location.pathname === "/teams/new";
  const isEditing = Boolean(teamId);
  const editingTeam = isEditing ? teams.find((t) => t.id === teamId) : undefined;
  const navigateToTeamCareerStats = (id: string) => navigate(`/stats/${encodeURIComponent(id)}`);

  const goToSavedTeam = (id: string) => {
    // A save can change both the name and the team's position in the list.
    setQuery("");
    setPage(null);
    refresh();
    navigate("/teams", { state: { savedTeamId: id, returnTo: SAVED_ID } satisfies ListState });
  };
  const leaveEditor = () =>
    navigate("/teams", {
      state: { returnTo: teamId ? editButtonId(teamId) : CREATE_ID } satisfies ListState,
    });
  const savedTeam = teams.find(({ id }) => id === savedTeamId);

  /** The visit to the list that already gave focus, so that a refresh doesn't take it again. */
  const returned = React.useRef("");
  React.useEffect(() => {
    if (isCreating || isEditing || !returnTo || returned.current === location.key) return;
    const target = document.getElementById(returnTo);
    if (!target) return;
    returned.current = location.key;
    target.focus();
  }, [isCreating, isEditing, returnTo, location.key, teams]);

  const editorHeader = (
    <EditorShellHeader>
      <BackBtn
        onClick={leaveEditor}
        data-testid="manage-teams-editor-back-button"
        aria-label="Back to team list"
      >
        ← Team List
      </BackBtn>
    </EditorShellHeader>
  );

  if (isCreating) {
    return (
      <EditorShell data-testid="manage-teams-editor-shell">
        <CustomTeamEditor
          key="new"
          onLeave={leaveEditor}
          onSave={goToSavedTeam}
          onCancel={leaveEditor}
        />
      </EditorShell>
    );
  }

  if (isEditing) {
    if (loading) {
      return (
        <EditorShell data-testid="manage-teams-editor-shell">
          {editorHeader}
          <EditorLoading>Loading team…</EditorLoading>
        </EditorShell>
      );
    }
    if (!editingTeam) {
      return (
        <EditorShell data-testid="manage-teams-editor-shell">
          {editorHeader}
          <NotFoundMsg>
            Team not found.{" "}
            <TeamListLink onClick={() => navigate("/teams")}>Back to Team List</TeamListLink>
          </NotFoundMsg>
        </EditorShell>
      );
    }
    return (
      <EditorShell data-testid="manage-teams-editor-shell">
        {/* The browser's history can go from one team straight to another. */}
        <CustomTeamEditor
          key={editingTeam.id}
          team={editingTeam}
          onLeave={leaveEditor}
          onCareerStats={() => navigateToTeamCareerStats(editingTeam.id)}
          onSave={goToSavedTeam}
          onCancel={leaveEditor}
        />
      </EditorShell>
    );
  }

  return (
    <ScreenContainer data-testid="manage-teams-screen">
      <ScreenHeader>
        <BackBtn onClick={onBack} data-testid="manage-teams-back-button" aria-label="Back to Home">
          ← Back to Home
        </BackBtn>
        <CreateBtn
          id={CREATE_ID}
          type="button"
          onClick={() => navigate("/teams/new")}
          data-testid="manage-teams-create-button"
        >
          {readDraft(undefined, undefined) ? (
            "Continue your new team"
          ) : (
            <>
              <Icon name="plus" size={16} /> Create team
            </>
          )}
        </CreateBtn>
      </ScreenHeader>

      <ScreenTitle id={TITLE_ID} tabIndex={-1}>
        <Icon name="teams" /> Manage Teams
      </ScreenTitle>

      <InfoBanner data-testid="team-portability-notice">
        Your custom teams remain saved on this device. Importing and exporting teams are currently
        unavailable.
      </InfoBanner>

      <div role="status">
        {savedTeam && (
          <SuccessMessage id={SAVED_ID} tabIndex={-1} data-testid="team-saved-message">
            {customTeamToDisplayName(savedTeam)} is saved.
          </SuccessMessage>
        )}
        {filledText && (
          <SuccessMessage data-testid="team-filled-message">{filledText}</SuccessMessage>
        )}
        {deletedName && <SrOnly>{deletedName} is deleted.</SrOnly>}
      </div>
      {savedTeam && (
        <PlayRow>
          <ManageTeamsActionBtn
            type="button"
            onClick={() => navigate("/exhibition/new")}
            data-testid="team-saved-play-button"
          >
            Play a game
          </ManageTeamsActionBtn>
        </PlayRow>
      )}

      {hasActiveGame && (
        <InfoBanner>
          Changes to saved teams apply to future games only and will not affect your current game.
        </InfoBanner>
      )}

      {!loading && (teams.length > 3 || query) && (
        <TeamSearch>
          <input
            type="search"
            value={query}
            placeholder="Find a team"
            aria-label="Find a team"
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
          />
          <span role="status">
            {matches.length} {matches.length === 1 ? "team" : "teams"}
          </span>
        </TeamSearch>
      )}
      {lastPage > 0 && (
        <TeamPages aria-label="Team pages">
          <button type="button" disabled={!current} onClick={() => setPage(current - 1)}>
            ← Previous
          </button>
          <span aria-live="polite">
            {current + 1} of {lastPage + 1}
          </span>
          <button
            type="button"
            disabled={current === lastPage}
            onClick={() => setPage(current + 1)}
          >
            Next →
          </button>
        </TeamPages>
      )}
      {loading ? (
        <EmptyState>Loading teams…</EmptyState>
      ) : teams.length === 0 ? (
        <Welcome
          panel
          title="No custom teams yet"
          body="Create your first team. Pick a name and colors, then build a roster or generate one."
          icon={<Icon name="teams" size={48} />}
        />
      ) : matches.length === 0 ? (
        <EmptyState>No matching teams. Try a city, team name or abbreviation.</EmptyState>
      ) : (
        <TeamList data-testid="custom-team-list">
          {visible.map((team) => (
            <TeamListItem
              key={team.id}
              team={team}
              onCareerStats={navigateToTeamCareerStats}
              onEdit={(id) => navigate(`/teams/${id}/edit`)}
              deleteError={deleteError?.teamId === team.id ? deleteError.message : undefined}
              onDelete={handleDeleteTeam}
              onFill={handleFillTeam}
            />
          ))}
        </TeamList>
      )}
    </ScreenContainer>
  );
};

export default ManageTeamsScreen;
