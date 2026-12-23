import * as React from "react";

import { closestCenter, DndContext } from "@dnd-kit/core";
import { CustomTeamLockedError } from "@feat/customTeams/storage/errors";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";
import { sendEvent } from "@shared/utils/analytics";
import { teamColorsOf } from "@shared/utils/teamColors";
import { NO_SHIRT_NUMBERS, teamShirtNumbers } from "@shared/utils/teamShirtNumbers";

import { generateTeamId } from "@storage/generateId";
import type { TeamWithRoster } from "@storage/types";

import {
  editorReducer,
  type EditorState,
  editorStateToCreateInput,
  initEditorState,
  numberSharedWith,
  validateEditorState,
} from "./editorState";
import { BenchFormSection, LineupFormSection, PitchersSection } from "./RosterSections";
import { ButtonRow, CancelBtn, EditorContainer, EditorTitle, ErrorMsg, SaveBtn } from "./styles";
import { TeamColorsSection } from "./TeamColorsSection";
import { TeamInfoSection } from "./TeamInfoSection";
import { TeamJerseySection } from "./TeamJerseySection";
import { TeamLogoSection } from "./TeamLogoSection";
import { useEditorDragHandlers } from "./useEditorDragHandlers";
import type { PendingPlayerImport } from "./useImportPlayerFile";
import { useImportPlayerFile } from "./useImportPlayerFile";
import { usePlayerExport } from "./usePlayerExport";

type Props = {
  /** Existing team to edit. Undefined means create-new mode. */
  team?: TeamWithRoster;
  onSave: (id: string) => void;
  onCancel: () => void;
};

const saveErrorText = (error: unknown): string => {
  if (error instanceof CustomTeamLockedError)
    return "This team is in an active season, so its roster can't change. To change only its colors, logo or jersey, reopen the team and pick them again.";
  return error instanceof Error ? error.message : "Save failed.";
};

const rosterText = ({ lineup, bench, pitchers }: EditorState): string =>
  JSON.stringify([lineup, bench, pitchers]);

const CustomTeamEditor: React.FunctionComponent<Props> = ({ team, onSave, onCancel }) => {
  const [state, dispatch] = React.useReducer(editorReducer, team, initEditorState);
  const initialState = React.useRef(state);
  const { createTeam, updateTeam, teams: allTeams } = useCustomTeams();
  const errorRef = React.useRef<HTMLParagraphElement>(null);

  // A new team gets its id up front, because its automatic colors come from it.
  const [newTeamId] = React.useState(generateTeamId);
  const teamId = team?.id ?? newTeamId;

  const isEditMode = !!team;
  const existingPlayerIds = React.useMemo(
    () =>
      new Set([
        ...(team?.roster.lineup.map((p) => p.id) ?? []),
        ...(team?.roster.bench?.map((p) => p.id) ?? []),
        ...(team?.roster.pitchers.map((p) => p.id) ?? []),
      ]),
    [team],
  );

  const savedNumbers = React.useMemo(
    () => (team ? teamShirtNumbers(team) : NO_SHIRT_NUMBERS),
    [team],
  );
  const { lineup, bench, pitchers } = state;
  const sharedNumbers = React.useMemo(
    () =>
      new Map(
        [...lineup, ...bench, ...pitchers].flatMap((player) => {
          const other = numberSharedWith({ lineup, bench, pitchers }, player);
          return other ? [[player.id, other.name.trim()] as const] : [];
        }),
      ),
    [lineup, bench, pitchers],
  );

  const lineupFileRef = React.useRef<HTMLInputElement>(null);
  const benchFileRef = React.useRef<HTMLInputElement>(null);
  const pitchersFileRef = React.useRef<HTMLInputElement>(null);
  const [pendingPlayerImport, setPendingPlayerImport] = React.useState<PendingPlayerImport | null>(
    null,
  );

  const handleExportPlayer = usePlayerExport();

  const handleImportPlayerFile = useImportPlayerFile({
    teamId: team?.id,
    allTeams,
    lineup: state.lineup,
    bench: state.bench,
    pitchers: state.pitchers,
    dispatch,
    setPendingPlayerImport,
  });

  // Pre-bind per-section handlers; useMemo caches the curried function return values.
  const handleImportLineupFile = React.useMemo(
    () => handleImportPlayerFile("lineup"),
    [handleImportPlayerFile],
  );
  const handleImportBenchFile = React.useMemo(
    () => handleImportPlayerFile("bench"),
    [handleImportPlayerFile],
  );
  const handleImportPitchersFile = React.useMemo(
    () => handleImportPlayerFile("pitchers"),
    [handleImportPlayerFile],
  );

  const { sensors, handleLineupBenchDragEnd, handlePitchersDragEnd } = useEditorDragHandlers({
    lineup: state.lineup,
    bench: state.bench,
    pitchers: state.pitchers,
    dispatch,
  });

  const handleSave = async () => {
    const saved = initialState.current;
    const shown = teamColorsOf({ id: teamId, colors: state.colors });
    const before = teamColorsOf({ id: teamId, colors: saved.colors });
    const colorsChanged = shown.primary !== before.primary || shown.secondary !== before.secondary;
    const logoChanged =
      state.mascot !== saved.mascot || state.logoOnUniforms !== saved.logoOnUniforms;
    const { jersey } = state;
    const jerseyChanged =
      jersey?.front !== saved.jersey?.front || jersey?.stripes !== saved.jersey?.stripes;
    // Compared by content, so an edit that was undone doesn't count. Adding a player always does:
    // removing an imported one again still has to reach the database.
    const rosterChanged = state.playerAdded || rosterText(state) !== rosterText(saved);
    // Saving looks alone leaves the roster out. A team in an active season, or an imported one
    // with roster problems, can then still change its colors, logo and jersey.
    const onlyLooks =
      isEditMode && (colorsChanged || logoChanged || jerseyChanged) && !rosterChanged;
    const err = onlyLooks ? "" : validateEditorState(state);
    if (err) {
      dispatch({ type: "SET_ERROR", error: err });
      setTimeout(() => {
        errorRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        errorRef.current?.focus();
      }, 0);
      return;
    }
    try {
      const input = editorStateToCreateInput(state);
      if (team) {
        await updateTeam(team.id, {
          ...(colorsChanged && { colors: input.colors }),
          ...(logoChanged && { logo: input.logo ?? null }),
          ...(jerseyChanged && { jersey: input.jersey ?? null }),
          ...(!onlyLooks && { roster: input.roster }),
        });
        sendEvent("team_saved", { how: "edit" });
        onSave(team.id);
      } else {
        const id = await createTeam(input, { id: newTeamId });
        sendEvent("team_saved", { how: "new" });
        onSave(id);
      }
    } catch (e) {
      dispatch({ type: "SET_ERROR", error: saveErrorText(e) });
      setTimeout(() => {
        errorRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        errorRef.current?.focus();
      }, 0);
    }
  };

  return (
    <EditorContainer>
      <EditorTitle>{team ? "Edit Team" : "Create Team"}</EditorTitle>

      <TeamInfoSection state={state} isEditMode={isEditMode} dispatch={dispatch} />
      <TeamColorsSection
        teamId={teamId}
        generatedColors={team?.autogen ? team.colors : undefined}
        state={state}
        dispatch={dispatch}
      />
      <TeamJerseySection teamId={teamId} state={state} dispatch={dispatch} />
      <TeamLogoSection teamId={teamId} state={state} dispatch={dispatch} />

      {state.error && (
        <ErrorMsg
          ref={errorRef}
          role="alert"
          tabIndex={-1}
          data-testid="custom-team-editor-error-summary"
        >
          {state.error}
        </ErrorMsg>
      )}

      <div data-testid="lineup-bench-dnd-container">
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragEnd={handleLineupBenchDragEnd}
        >
          <LineupFormSection
            lineup={state.lineup}
            existingPlayerIds={existingPlayerIds}
            savedNumbers={savedNumbers}
            sharedNumbers={sharedNumbers}
            pendingPlayerImport={pendingPlayerImport}
            dispatch={dispatch}
            setPendingPlayerImport={setPendingPlayerImport}
            lineupFileRef={lineupFileRef}
            onImportFile={handleImportLineupFile}
            handleExportPlayer={handleExportPlayer}
          />
          <BenchFormSection
            bench={state.bench}
            existingPlayerIds={existingPlayerIds}
            savedNumbers={savedNumbers}
            sharedNumbers={sharedNumbers}
            pendingPlayerImport={pendingPlayerImport}
            dispatch={dispatch}
            setPendingPlayerImport={setPendingPlayerImport}
            benchFileRef={benchFileRef}
            onImportFile={handleImportBenchFile}
            handleExportPlayer={handleExportPlayer}
          />
        </DndContext>
      </div>
      <PitchersSection
        pitchers={state.pitchers}
        existingPlayerIds={existingPlayerIds}
        savedNumbers={savedNumbers}
        sharedNumbers={sharedNumbers}
        pendingPlayerImport={pendingPlayerImport}
        dispatch={dispatch}
        setPendingPlayerImport={setPendingPlayerImport}
        pitchersFileRef={pitchersFileRef}
        onImportFile={handleImportPitchersFile}
        handleExportPlayer={handleExportPlayer}
        sensors={sensors}
        handlePitchersDragEnd={handlePitchersDragEnd}
      />

      <ButtonRow>
        <SaveBtn type="button" onClick={handleSave} data-testid="custom-team-save-button">
          Save Team
        </SaveBtn>
        <CancelBtn type="button" onClick={onCancel} data-testid="custom-team-cancel-button">
          Cancel
        </CancelBtn>
      </ButtonRow>
      {state.error && (
        <ErrorMsg role="presentation" aria-hidden="true" data-testid="custom-team-save-error-hint">
          {state.error}
        </ErrorMsg>
      )}
    </EditorContainer>
  );
};

export default CustomTeamEditor;
