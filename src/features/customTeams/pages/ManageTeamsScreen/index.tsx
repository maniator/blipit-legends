import * as React from "react";

import { SrOnly } from "@blipit/broadcast/components/shared.styles";
import { rosterSize } from "@blipit/league";
import { customTeamToDisplayName } from "@feat/customTeams/adapters/customTeamAdapter";
import type { ImportCustomTeamsResult } from "@feat/customTeams/storage/customTeamExportImport";
import { CustomTeamStore } from "@feat/customTeams/storage/customTeamStore";
import { CustomTeamLockedError } from "@feat/customTeams/storage/errors";
import { fillTeam } from "@feat/customTeams/storage/fillTeam";
import { problemText } from "@feat/space/problemText";
import Fold from "@shared/components/Fold";
import Icon from "@shared/components/Icon";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router";

import { isOutOfSpace } from "@storage/deviceSpace";
import { downloadJson, teamsFilename } from "@storage/saveIO";

import CustomTeamEditor from "../../components/CustomTeamEditor";
import { readDraft } from "../../components/CustomTeamEditor/keptDraft";
import { useImportCustomTeams } from "../../hooks/useImportCustomTeams";
import {
  BackBtn,
  CreateBtn,
  DuplicateConfirmActions,
  DuplicateConfirmBanner,
  DuplicateConfirmList,
  DuplicateConfirmNote,
  DuplicateConfirmTitle,
  EditorLoading,
  EditorShell,
  EditorShellHeader,
  EmptyState,
  ErrorMessage,
  FileInput,
  HeaderActions,
  ImportExportBtn,
  ImportExportRow,
  ImportExportSection,
  ImportExportTitle,
  InfoBanner,
  NotFoundMsg,
  PasteActions,
  PasteTextarea,
  PlayRow,
  ScreenContainer,
  ScreenHeader,
  ScreenTitle,
  SuccessMessage,
  TeamList,
  TeamListLink,
} from "./styles";
import TeamListItem, { editButtonId } from "./TeamListItem";

/** How the list was reached, kept with its place in the browser's history. */
type ListState = {
  savedTeamId?: string;
  /** The id of what gets focus after leaving the editor. */
  returnTo?: string;
};

const TITLE_ID = "manage-teams-title";
const SAVED_ID = "team-saved";
const CREATE_ID = "create-team";

type Props = {
  onBack: () => void;
  /** When true, shows a non-blocking info banner that edits won't affect the current game. */
  hasActiveGame?: boolean;
};

const formatImportSuccessMessage = (result: ImportCustomTeamsResult): string => {
  const count = result.created + result.remapped;
  if (count === 0) {
    if (result.skipped > 0) {
      return `${result.skipped} team(s) already exist. Nothing new was imported.`;
    }
    return "No teams imported.";
  }
  const remapNote = result.remapped > 0 ? ` (${result.remapped} ID(s) remapped)` : "";
  const skippedNote = result.skipped > 0 ? ` (${result.skipped} already existed, skipped)` : "";
  const playerDupNote =
    result.duplicatePlayerWarnings.length > 0
      ? ` Player duplicate: ${result.duplicatePlayerWarnings[0]}`
      : "";
  return `Imported ${count} team(s).${remapNote}${skippedNote}${playerDupNote}`;
};

const ManageTeamsScreen: React.FunctionComponent<Props> = ({ onBack, hasActiveGame }) => {
  const { teams, loading, deleteTeam, refresh } = useCustomTeams();
  const navigate = useNavigate();
  const { teamId } = useParams<{ teamId: string }>();
  const location = useLocation();
  const { savedTeamId, returnTo } = (location.state ?? {}) as ListState;
  const [params] = useSearchParams();
  const importFileRef = React.useRef<HTMLInputElement>(null);
  const [importSuccess, setImportSuccess] = React.useState<string | null>(null);
  const [deleteError, setDeleteError] = React.useState<{ teamId: string; message: string } | null>(
    null,
  );
  const [deletedName, setDeletedName] = React.useState("");
  const [filledText, setFilledText] = React.useState("");
  const [exportError, setExportError] = React.useState<string | null>(null);

  const {
    pasteJson,
    setPasteJson,
    importError,
    importing,
    pendingDuplicateImport,
    confirmDuplicateImport,
    cancelDuplicateImport,
    handleFileImport,
    handlePasteImport,
    handlePasteFromClipboard,
  } = useImportCustomTeams({
    importFn: (json, options) => CustomTeamStore.importCustomTeams(json, options),
    onSuccess: (result) => {
      refresh();
      setDeletedName("");
      setImportSuccess(formatImportSuccessMessage(result));
    },
  });

  const handleExportTeam = async (id: string) => {
    try {
      setExportError(null);
      const json = await CustomTeamStore.exportCustomTeams([id]);
      downloadJson(json, teamsFilename());
    } catch {
      setExportError("Failed to export team. Please try again.");
    }
  };

  const handleExportAll = async () => {
    try {
      setExportError(null);
      const json = await CustomTeamStore.exportCustomTeams();
      downloadJson(json, teamsFilename());
    } catch {
      setExportError("Failed to export teams. Please try again.");
    }
  };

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
    const neighbor = teams[at + 1] ?? teams[at - 1];
    try {
      await deleteTeam(id);
      afterDelete.current = { gone: id, next: neighbor ? editButtonId(neighbor.id) : TITLE_ID };
      setDeletedName(customTeamToDisplayName(teams[at]));
      // Or it would say so again once the team is imported.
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

  // Deeper in the editor, its own way back is the only one.
  const isInsideEditor = params.has("player") || (isEditing && params.has("part"));
  const goToSavedTeam = (id: string) => {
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

  const editorHeader = !isInsideEditor && (
    <EditorShellHeader>
      <BackBtn
        onClick={leaveEditor}
        data-testid="manage-teams-editor-back-button"
        aria-label="Back to team list"
      >
        ← Team List
      </BackBtn>
      {editingTeam && (
        <HeaderActions>
          <ImportExportBtn
            type="button"
            onClick={() => navigateToTeamCareerStats(editingTeam.id)}
            data-testid="manage-teams-editor-career-stats-button"
          >
            Career Stats
          </ImportExportBtn>
        </HeaderActions>
      )}
    </EditorShellHeader>
  );

  if (isCreating) {
    return (
      <EditorShell data-testid="manage-teams-editor-shell">
        {editorHeader}
        <CustomTeamEditor key="new" onSave={goToSavedTeam} onCancel={leaveEditor} />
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
        {editorHeader}
        {/* The browser's history can go from one team straight to another. */}
        <CustomTeamEditor
          key={editingTeam.id}
          team={editingTeam}
          onTeamChanged={refresh}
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
      </ScreenHeader>

      <ScreenTitle id={TITLE_ID} tabIndex={-1}>
        <Icon name="teams" /> Manage Teams
      </ScreenTitle>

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
          <ImportExportBtn
            type="button"
            onClick={() => navigate("/exhibition/new")}
            data-testid="team-saved-play-button"
          >
            Play a game
          </ImportExportBtn>
        </PlayRow>
      )}

      {hasActiveGame && (
        <InfoBanner>
          Changes to saved teams apply to future games only and will not affect your current game.
        </InfoBanner>
      )}

      <CreateBtn
        id={CREATE_ID}
        type="button"
        onClick={() => navigate("/teams/new")}
        data-testid="manage-teams-create-button"
      >
        {readDraft(undefined, undefined) ? "Continue your new team" : "+ Create New Team"}
      </CreateBtn>

      {loading ? (
        <EmptyState>Loading teams…</EmptyState>
      ) : teams.length === 0 ? (
        <EmptyState>No custom teams yet. Create your first team!</EmptyState>
      ) : (
        <TeamList data-testid="custom-team-list">
          {teams.map((team) => (
            <TeamListItem
              key={team.id}
              team={team}
              onCareerStats={navigateToTeamCareerStats}
              onEdit={(id) => navigate(`/teams/${id}/edit`)}
              deleteError={deleteError?.teamId === team.id ? deleteError.message : undefined}
              onDelete={handleDeleteTeam}
              onExport={handleExportTeam}
              onFill={handleFillTeam}
            />
          ))}
        </TeamList>
      )}

      <ImportExportSection data-testid="teams-import-export-section">
        <ImportExportTitle>Import / Export Teams</ImportExportTitle>
        <ImportExportRow>
          {teams.length > 0 && (
            <ImportExportBtn
              type="button"
              onClick={handleExportAll}
              data-testid="export-all-teams-button"
            >
              ↓ Export All Teams
            </ImportExportBtn>
          )}
          <ImportExportBtn
            type="button"
            onClick={() => {
              setImportSuccess(null);
              importFileRef.current?.click();
            }}
            disabled={importing}
            data-testid="import-teams-button"
          >
            {importing ? "Importing…" : "↑ Import from File"}
          </ImportExportBtn>
          <FileInput
            ref={importFileRef}
            type="file"
            accept=".json,application/json"
            onChange={handleFileImport}
            data-testid="import-teams-file-input"
            aria-label="Import teams file"
          />
        </ImportExportRow>
        <Fold label="Paste a team as text instead" data-testid="import-teams-paste-fold">
          <PasteTextarea
            value={pasteJson}
            onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) => setPasteJson(e.target.value)}
            placeholder='{"type":"customTeams","formatVersion":1,"payload":{"teams":[…]}}'
            data-testid="import-teams-paste-textarea"
            aria-label="Paste teams JSON"
          />
          <PasteActions>
            <ImportExportBtn
              type="button"
              onClick={() => {
                setImportSuccess(null);
                handlePasteImport();
              }}
              disabled={importing}
              data-testid="import-teams-paste-button"
            >
              {importing ? "Importing…" : "↑ Import from Text"}
            </ImportExportBtn>
            {typeof navigator !== "undefined" && navigator.clipboard && (
              <ImportExportBtn
                type="button"
                onClick={handlePasteFromClipboard}
                data-testid="import-teams-clipboard-button"
              >
                Paste from Clipboard
              </ImportExportBtn>
            )}
          </PasteActions>
        </Fold>
        {exportError && <ErrorMessage data-testid="export-teams-error">{exportError}</ErrorMessage>}
        {importError && <ErrorMessage data-testid="import-teams-error">{importError}</ErrorMessage>}
        {pendingDuplicateImport && (
          <DuplicateConfirmBanner data-testid="teams-duplicate-banner" role="alert">
            <DuplicateConfirmTitle>
              <Icon name="warning" /> Duplicate players detected
            </DuplicateConfirmTitle>
            <DuplicateConfirmList>
              {pendingDuplicateImport.warnings.map((w, i) => (
                <li key={i}>{w}</li>
              ))}
            </DuplicateConfirmList>
            <DuplicateConfirmNote>
              These players may already be in your collection and will be duplicated if you
              continue.
            </DuplicateConfirmNote>
            <DuplicateConfirmActions>
              <ImportExportBtn
                type="button"
                onClick={cancelDuplicateImport}
                data-testid="teams-duplicate-cancel-button"
              >
                Cancel
              </ImportExportBtn>
              <ImportExportBtn
                type="button"
                onClick={confirmDuplicateImport}
                data-testid="teams-duplicate-confirm-button"
              >
                Import anyway
              </ImportExportBtn>
            </DuplicateConfirmActions>
          </DuplicateConfirmBanner>
        )}
        {importSuccess && !importError && !pendingDuplicateImport && (
          <SuccessMessage data-testid="import-teams-success">{importSuccess}</SuccessMessage>
        )}
      </ImportExportSection>
    </ScreenContainer>
  );
};

export default ManageTeamsScreen;
