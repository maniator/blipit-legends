import * as React from "react";

import { closestCenter, DndContext } from "@dnd-kit/core";
import { CustomTeamLockedError } from "@feat/customTeams/storage/errors";
import { problemText } from "@feat/space/problemText";
import ConfirmWindow from "@shared/components/ConfirmWindow";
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
  listEditorProblems,
  listTeamInfoProblems,
  numberSharedWith,
} from "./editorState";
import { ErrorText } from "./ErrorText";
import { forgetDraft, keepDraft, readDraft } from "./keptDraft";
import { BenchFormSection, LineupFormSection, PitchersSection } from "./RosterSections";
import {
  ButtonRow,
  CancelBtn,
  EditorContainer,
  EditorTitle,
  ErrorMsg,
  FieldHint,
  GenerateBtn,
  KeptNote,
  SaveBar,
  SaveBtn,
} from "./styles";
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
  /** The saved team changed while it is still open: an imported player is saved at once. */
  onTeamChanged?: () => void;
  onCancel: () => void;
};

const saveErrorText = (error: unknown): string => {
  if (error instanceof CustomTeamLockedError)
    return "This team is in an active season, so its names and roster can't change until the season ends. To change only its colors, logo or jersey, reopen the team and pick them again.";
  return problemText(error, "Save failed.");
};

const rosterText = ({ lineup, bench, pitchers }: EditorState): string =>
  JSON.stringify([lineup, bench, pitchers]);

const draftText = (state: EditorState): string => {
  const { name, abbreviation, city, colors, mascot, logoOnUniforms, jersey } = state;
  return JSON.stringify([
    [name, abbreviation, city, colors, mascot, logoOnUniforms, jersey],
    rosterText(state),
  ]);
};

const CustomTeamEditor: React.FunctionComponent<Props> = ({
  team,
  onSave,
  onTeamChanged,
  onCancel,
}) => {
  const [kept, setKept] = React.useState(() => readDraft(team?.id, team?.updatedAt));
  const [savedState] = React.useState(() => initEditorState(team));
  const [state, dispatch] = React.useReducer(editorReducer, kept?.state ?? savedState);
  const { createTeam, updateTeam, teams: allTeams } = useCustomTeams();
  const errorRef = React.useRef<HTMLDivElement>(null);

  // A new team gets its id up front, because its automatic colors come from it.
  const [newTeamId] = React.useState(() => kept?.teamId ?? generateTeamId());
  const teamId = team?.id ?? newTeamId;
  const editedId = team?.id;
  // An import saves its player at once, and with it a new date.
  const [savedAt, setSavedAt] = React.useState(team?.updatedAt);

  // Saving updates the team before this closes, which must not bring the draft back.
  const isSaved = React.useRef(false);
  React.useEffect(() => {
    if (isSaved.current) return;
    // Looks at the content, so that opening a team, or undoing a change, keeps nothing.
    if (draftText(state) === draftText(savedState)) forgetDraft(editedId);
    else keepDraft(editedId, { teamId, savedAt, state });
  }, [state, savedState, editedId, teamId, savedAt]);

  const startOver = () => {
    dispatch({ type: "RESET", state: savedState });
    setKept(null);
  };

  const isEditMode = !!team;
  const existingPlayerIds = React.useMemo(
    () =>
      new Set([
        ...savedState.lineup.map((p) => p.id),
        ...savedState.bench.map((p) => p.id),
        ...savedState.pitchers.map((p) => p.id),
      ]),
    [savedState],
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

  const handleTeamSaved = React.useCallback(
    (updatedAt: string) => {
      setSavedAt(updatedAt);
      onTeamChanged?.();
    },
    [onTeamChanged],
  );
  const handleImportPlayerFile = useImportPlayerFile({
    teamId: team?.id,
    allTeams,
    lineup: state.lineup,
    bench: state.bench,
    pitchers: state.pitchers,
    dispatch,
    setPendingPlayerImport,
    onTeamSaved: handleTeamSaved,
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
    const saved = savedState;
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
    const input = editorStateToCreateInput(state);
    const savedInput = editorStateToCreateInput(saved);
    const renamed = {
      ...(input.name !== savedInput.name && { name: input.name }),
      ...(input.abbreviation !== savedInput.abbreviation && { abbreviation: input.abbreviation }),
      ...(input.city !== savedInput.city && { city: input.city ?? "" }),
    };
    const infoChanged = Object.keys(renamed).length > 0;
    // Without a change to the players, saving leaves the roster out. A team in an active season
    // can then still change its colors, logo and jersey, and an imported one with roster problems its
    // names too.
    const keepsRoster =
      isEditMode &&
      !rosterChanged &&
      (colorsChanged || logoChanged || jerseyChanged || infoChanged);
    const problems = !keepsRoster
      ? listEditorProblems(state)
      : infoChanged
        ? listTeamInfoProblems(state)
        : [];
    if (problems.length > 0) {
      dispatch({ type: "SET_ERROR", error: problems[0], problems });
      setTimeout(() => {
        errorRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        errorRef.current?.focus();
      }, 0);
      return;
    }
    isSaved.current = true;
    try {
      if (team) {
        await updateTeam(team.id, {
          ...renamed,
          ...(colorsChanged && { colors: input.colors }),
          ...(logoChanged && { logo: input.logo ?? null }),
          ...(jerseyChanged && { jersey: input.jersey ?? null }),
          ...(!keepsRoster && { roster: input.roster }),
        });
        forgetDraft(editedId);
        sendEvent("team_saved", { how: "edit" });
        onSave(team.id);
      } else {
        const id = await createTeam(input, { id: newTeamId });
        forgetDraft(editedId);
        sendEvent("team_saved", { how: "new" });
        onSave(id);
      }
    } catch (e) {
      isSaved.current = false;
      dispatch({ type: "SET_ERROR", error: saveErrorText(e) });
      setTimeout(() => {
        errorRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
        errorRef.current?.focus();
      }, 0);
    }
  };

  const [askingToLeave, setAskingToLeave] = React.useState(false);
  const leave = () => {
    forgetDraft(editedId);
    onCancel();
  };
  const cancel = () => {
    if (draftText(state) === draftText(savedState)) leave();
    else setAskingToLeave(true);
  };

  const problemCount = state.problems?.length ?? 0;

  return (
    <EditorContainer>
      <EditorTitle>{team ? "Edit Team" : "Create Team"}</EditorTitle>

      {kept?.state === state && (
        <KeptNote role="status" data-testid="custom-team-kept-draft">
          <span>We kept the changes you hadn’t saved.</span>
          <GenerateBtn
            type="button"
            onClick={startOver}
            data-testid="custom-team-start-over-button"
          >
            {team ? "Undo them" : "Start over"}
          </GenerateBtn>
        </KeptNote>
      )}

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
          <ErrorText state={state} />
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

      <SaveBar>
        {state.error && (
          <ErrorMsg
            role="presentation"
            aria-hidden="true"
            data-testid="custom-team-save-error-hint"
          >
            {state.error}
            {problemCount > 1 && ` And ${problemCount - 1} more, listed above.`}
          </ErrorMsg>
        )}
        {!isEditMode && (
          <FieldHint data-testid="custom-team-lock-warning">
            After saving, players’ main ratings can’t change. Names can.
          </FieldHint>
        )}
        <ButtonRow>
          <CancelBtn type="button" onClick={cancel} data-testid="custom-team-cancel-button">
            Cancel
          </CancelBtn>
          <SaveBtn type="button" onClick={handleSave} data-testid="custom-team-save-button">
            Save Team
          </SaveBtn>
        </ButtonRow>
      </SaveBar>
      {askingToLeave && (
        <ConfirmWindow
          title={team ? "Discard your changes?" : "Discard this team?"}
          goAhead="Discard"
          wayOut="Keep editing"
          onClose={() => setAskingToLeave(false)}
          onGoAhead={leave}
        >
          {team
            ? "What you changed since the last save is lost. Players you imported stay on the team."
            : "It isn’t saved yet, so everything you entered is lost."}
        </ConfirmWindow>
      )}
    </EditorContainer>
  );
};

export default CustomTeamEditor;
