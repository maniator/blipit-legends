import * as React from "react";

import { CustomTeamLockedError } from "@feat/customTeams/storage/errors";
import { problemText } from "@feat/space/problemText";
import ConfirmWindow from "@shared/components/ConfirmWindow";
import Icon from "@shared/components/Icon";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";
import { useMediaQuery } from "@shared/hooks/useMediaQuery";
import { sendEvent } from "@shared/utils/analytics";
import { mq } from "@shared/utils/mediaQueries";
import { NO_SHIRT_NUMBERS, teamShirtNumbers } from "@shared/utils/teamShirtNumbers";

import type { TeamWithRoster } from "@storage/types";

import { makeBlankBatter, makeBlankPitcher } from "./blankPlayers";
import type { EditorPlayer, EditorProblem, RosterSection } from "./editorState";
import {
  editorStateToCreateInput,
  listTeamInfoProblems,
  numbersForNew,
  openPositions,
} from "./editorState";
import { ErrorText } from "./ErrorText";
import { FillRoster, WholeTeam } from "./FillRoster";
import { LookPart } from "./LookPart";
import { PlayerIndex } from "./PlayerIndex";
import { openButtonId } from "./PlayerRow";
import { PlayerScreen } from "./PlayerScreen";
import { RosterSections, sectionHeadingId } from "./RosterSections";
import { StepNav } from "./StepNav";
import {
  BackLink,
  ButtonRow,
  CancelBtn,
  EditorContainer,
  EditorKicker,
  EditorTitle,
  ErrorMsg,
  GenerateBtn,
  KeptNote,
  SaveBar,
  SaveBarHint,
  SaveBtn,
} from "./styles";
import { TeamCards } from "./TeamCards";
import { changesTo, problemsOf, updatesFor } from "./teamChanges";
import { TeamInfoSection } from "./TeamInfoSection";
import { TeamStage } from "./TeamStage";
import type { EditorPart, EditorPlace, EditorStep } from "./useEditorPlace";
import { STEPS, useEditorPlace } from "./useEditorPlace";
import type { PendingPlayerImport } from "./useImportPlayerFile";
import { useImportPlayerFile } from "./useImportPlayerFile";
import { useKeptMascot } from "./useKeptMascot";
import { usePlayerExport } from "./usePlayerExport";
import { usePlayerLooks } from "./usePlayerLooks";
import { useTeamDraft } from "./useTeamDraft";
import {
  Main,
  Picture,
  PlayerNav,
  PlayerNavButton,
  Side,
  SrOnly,
  TitleRow,
  Workspace,
} from "./workspaceStyles";

type Props = {
  /** Existing team to edit. Undefined means create-new mode. */
  team?: TeamWithRoster;
  onSave: (id: string) => void;
  /** The saved team changed while it is still open: an imported player is saved at once. */
  onTeamChanged?: () => void;
  onCancel: () => void;
};

const TITLE_ID = "team-editor-title";
const ERRORS_ID = "team-editor-errors";
const SECTIONS: readonly RosterSection[] = ["lineup", "bench", "pitchers"];

const saveErrorText = (error: unknown): string => {
  if (error instanceof CustomTeamLockedError)
    return "This team is in an active season, so its names and roster can't change until the season ends. To save only its colors, logo or jersey, first change the names and players back, or press Cancel and pick just those again.";
  return problemText(error, "Save failed.");
};

const titleOf = (part: EditorPart, team: TeamWithRoster | undefined): string => {
  if (part === "team") return team?.name ?? "";
  if (part === "look") return "Colors, jersey and mascot";
  if (part === "players") return "Players";
  return team ? "Name and city" : "Name your team";
};

const CustomTeamEditor: React.FunctionComponent<Props> = ({
  team,
  onSave,
  onTeamChanged,
  onCancel,
}) => {
  const isNew = !team;
  const {
    teamId,
    state: draft,
    savedState,
    dispatch,
    isChanged,
    wasKept,
    startOver,
    setSavedAt,
    isSaved,
    forget,
  } = useTeamDraft(team);
  const { state, resolve: resolveKeptMascot } = useKeptMascot(teamId, draft, team && savedState);
  const { createTeam, updateTeam, teams: allTeams } = useCustomTeams();
  const isDesktop = useMediaQuery(mq.desktop);
  const looks = usePlayerLooks(teamId, state);
  const place = useEditorPlace(isNew ? "name" : "team");
  const { part, go } = place;

  // ── Who is open ─────────────────────────────────────────────────────────────
  const everyone = SECTIONS.flatMap((section) =>
    (state[section] as EditorPlayer[]).map((player, index) => ({ player, section, index })),
  );
  const at = everyone.findIndex(({ player }) => player.id === place.playerId);
  // The address may name somebody who was removed since.
  const open = everyone[at];
  const openId = open?.player.id;
  const layout = open ? "player" : part;
  // Where there is room, a saved team's page has the lists on it.
  const rosterPart = isNew || !isDesktop ? "players" : "team";

  // ── Where focus goes ────────────────────────────────────────────────────────
  /** Set right before a change of place. "" leaves focus alone. */
  const focusNext = React.useRef<string | undefined>(undefined);
  const lastOpen = React.useRef(openId);
  const lastPlace = React.useRef(`${part} ${openId}`);
  React.useEffect(() => {
    const now = `${part} ${openId}`;
    if (now === lastPlace.current) return;
    lastPlace.current = now;
    const cameFrom = lastOpen.current;
    lastOpen.current = openId;
    const wanted = focusNext.current;
    focusNext.current = undefined;
    if (wanted === "") return;
    const row = !openId && cameFrom ? document.getElementById(openButtonId(cameFrom)) : null;
    const target = wanted ? document.getElementById(wanted) : row;
    (target ?? document.getElementById(TITLE_ID))?.focus();
  }, [part, openId]);

  // The page before is gone, and focus with it.
  React.useEffect(() => document.getElementById(TITLE_ID)?.focus(), []);

  const isLost = place.playerId !== undefined && !open;
  React.useEffect(() => {
    if (isLost) go({ part }, { replace: true });
  }, [isLost, go, part]);

  /** Read out by screen readers. */
  const [said, setSaid] = React.useState("");

  const goTo = (next: EditorPlace, focus?: string, options?: { replace?: boolean }) => {
    if (next.part === part && next.playerId === openId) {
      document.getElementById(focus ?? TITLE_ID)?.focus();
      return;
    }
    focusNext.current = focus;
    go(next, options);
  };
  const openPlayer = (playerId: string) => goTo({ part: open ? part : rosterPart, playerId });
  const openNeighbor = (by: 1 | -1) =>
    goTo({ part, playerId: everyone[at + by].player.id }, "", { replace: true });

  /** Whoever was just added by hand, to offer another one. */
  const [addedId, setAddedId] = React.useState("");
  const savedNumbers = React.useMemo(
    () => (team ? teamShirtNumbers(team) : NO_SHIRT_NUMBERS),
    [team],
  );
  const addPlayer = (section: RosterSection) => {
    const player =
      section === "pitchers"
        ? makeBlankPitcher(state.pitchers.some(({ position }) => position === "SP") ? "RP" : "SP")
        : makeBlankBatter(section === "lineup" ? openPositions(state.lineup)[0] : undefined);
    const jerseyNumber = numbersForNew(state, [player], savedNumbers).get(player.id);
    dispatch({ type: "ADD_PLAYER", section, player: { ...player, jerseyNumber } });
    setAddedId(player.id);
    openPlayer(player.id);
  };

  // ── What stops the team from being saved ────────────────────────────────────
  /** Problems show once the user tried to save, and go away as they are fixed. */
  const [tried, setTried] = React.useState(false);
  const changes = isNew ? undefined : changesTo(teamId, state, savedState);
  const takenNames = React.useMemo(
    () => new Set(allTeams.filter(({ id }) => id !== teamId).map(({ name }) => name.toLowerCase())),
    [allTeams, teamId],
  );
  const problems = problemsOf(state, changes, takenNames);
  /** The last step has the button that saves, so it lists everything. */
  const belongsHere = ({ part: where, playerId }: EditorProblem) =>
    openId ? playerId === openId : !isNew || part === "players" || where === part;
  const shownProblems = tried ? problems.filter(belongsHere) : [];
  const faulty = new Set(tried ? problems.flatMap(({ playerId }) => playerId ?? []) : []);
  const openProblem = ({ part: where, playerId, field, list }: EditorProblem) =>
    playerId
      ? openPlayer(playerId)
      : goTo(
          { part: where === "players" ? rosterPart : where },
          field ?? sectionHeadingId(list ?? "lineup"),
        );

  /** Counts failed saves, so that focus goes to the reasons each time. */
  const [failures, setFailures] = React.useState(0);
  React.useEffect(() => {
    if (failures > 0) document.getElementById(ERRORS_ID)?.focus();
  }, [failures]);
  const { error } = state;
  React.useEffect(() => {
    if (error) document.getElementById(ERRORS_ID)?.focus();
  }, [error]);

  const [isSaving, setIsSaving] = React.useState(false);
  const save = async () => {
    // A second tap would save the team again, or bring its draft back.
    if (isSaved.current) return;
    if (problems.length > 0) {
      setTried(true);
      dispatch({ type: "SET_ERROR", error: "" });
      setFailures((n) => n + 1);
      return;
    }
    isSaved.current = true;
    setIsSaving(true);
    try {
      const toSave = await resolveKeptMascot();
      // Players in drafts of earlier versions get new ids now, so the look they were shown with goes along.
      const withLook = <T extends EditorPlayer>(player: T): T => ({
        ...player,
        look: player.look ?? looks.get(player.id),
      });
      const looked = {
        ...toSave,
        lineup: toSave.lineup.map(withLook),
        bench: toSave.bench.map(withLook),
        pitchers: toSave.pitchers.map(withLook),
      };
      const saveChanges = changes ? changesTo(teamId, toSave, savedState) : undefined;
      const id = saveChanges
        ? teamId
        : await createTeam(editorStateToCreateInput(looked), { id: teamId });
      if (saveChanges) {
        const updates = updatesFor(looked, saveChanges);
        if (Object.keys(updates).length > 0) await updateTeam(teamId, updates);
      }
      forget();
      sendEvent("team_saved", { how: isNew ? "new" : "edit" });
      onSave(id);
    } catch (e) {
      isSaved.current = false;
      setIsSaving(false);
      dispatch({ type: "SET_ERROR", error: saveErrorText(e) });
      setFailures((n) => n + 1);
    }
  };

  const [askingToLeave, setAskingToLeave] = React.useState(false);
  const leave = () => {
    forget();
    onCancel();
  };

  // ── Players from files ──────────────────────────────────────────────────────
  const [pendingPlayerImport, setPendingPlayerImport] = React.useState<PendingPlayerImport | null>(
    null,
  );
  const handleTeamSaved = React.useCallback(
    (updatedAt: string) => {
      setSavedAt(updatedAt);
      onTeamChanged?.();
    },
    [onTeamChanged, setSavedAt],
  );
  const importPlayerFile = useImportPlayerFile({
    teamId: team?.id,
    allTeams,
    lineup: state.lineup,
    bench: state.bench,
    pitchers: state.pitchers,
    dispatch,
    setPendingPlayerImport,
    onTeamSaved: handleTeamSaved,
  });
  const exportPlayer = usePlayerExport();

  const existingPlayerIds = React.useMemo(
    () =>
      new Set(
        SECTIONS.flatMap((section) => [
          ...savedState[section].map(({ id }) => id),
          ...(team?.roster[section]?.map(({ id }) => id) ?? []),
        ]),
      ),
    [savedState, team],
  );

  // ── What is on the page ─────────────────────────────────────────────────────
  const step = STEPS.findIndex((one) => one === part);
  const nextStep = isNew && !open ? STEPS[step + 1] : undefined;
  const hasRosterHere = layout === "players" || (layout === "team" && isDesktop);
  // On the way back from a player, focus returns to their row by itself.
  const backTo = open ? rosterPart : "team";
  const showsBack = Boolean(open) || (!isNew && part !== "team");
  const canAddAnother =
    open?.player.id === addedId && !(open.section === "lineup" && state.lineup.length >= 9);
  const unfinished = new Set<EditorStep>(
    // The name comes first, so later steps are the ones it is missing from.
    listTeamInfoProblems(state).length > 0 ? ["name"] : [],
  );
  const title = open ? open.player.name.trim() || "New player" : titleOf(part, team);
  // Keep Tab stops clear of sticky UI without moving a tap target before its click completes.
  const keyboardFocus = React.useRef(false);
  const noteKeyboardFocus = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === "Tab") keyboardFocus.current = true;
  };
  const notePointerFocus = () => {
    keyboardFocus.current = false;
  };
  const keepKeyboardFocusVisible = (event: React.FocusEvent<HTMLElement>) => {
    if (!isDesktop && keyboardFocus.current) {
      event.target.scrollIntoView({ block: "center", inline: "nearest" });
    }
  };

  return (
    <EditorContainer
      onKeyDownCapture={noteKeyboardFocus}
      onPointerDownCapture={notePointerFocus}
      onFocusCapture={keepKeyboardFocusVisible}
    >
      <SrOnly role="status" data-testid="team-editor-said">
        {said}
      </SrOnly>
      {showsBack && (
        <BackLink
          type="button"
          onClick={() => goTo({ part: backTo })}
          data-testid="team-editor-back"
        >
          ← {backTo === "players" ? "Players" : team?.name}
        </BackLink>
      )}
      {isNew && !open && part !== "team" && (
        <StepNav step={part} unfinished={unfinished} onOpen={(next) => goTo({ part: next })} />
      )}
      <TitleRow>
        <div>
          <EditorKicker>{isNew ? "Create Team" : "Edit Team"}</EditorKicker>
          <EditorTitle id={TITLE_ID} tabIndex={-1}>
            {title}
          </EditorTitle>
        </div>
        {open && (
          <PlayerNav>
            <SrOnly role="status">
              {title}, {at + 1} of {everyone.length}
            </SrOnly>
            {([-1, 1] as const).map((by) => {
              const neighbor = everyone[at + by]?.player;
              const word = by < 0 ? "Previous" : "Next";
              return (
                <PlayerNavButton
                  key={by}
                  type="button"
                  aria-disabled={!neighbor}
                  aria-label={
                    neighbor
                      ? `${word} player: ${neighbor.name.trim() || "New player"}`
                      : `${word} player`
                  }
                  onClick={() => neighbor && openNeighbor(by)}
                  data-testid={by < 0 ? "previous-player" : "next-player"}
                >
                  {by < 0 ? "‹" : "›"}
                </PlayerNavButton>
              );
            })}
          </PlayerNav>
        )}
      </TitleRow>

      {wasKept && !open && (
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

      {(error || shownProblems.length > 0) && (
        <ErrorMsg
          id={ERRORS_ID}
          role={error ? "alert" : "group"}
          aria-label={error ? undefined : "What to fix"}
          tabIndex={-1}
          data-testid="custom-team-editor-error-summary"
        >
          <ErrorText error={error} problems={shownProblems} onOpen={openProblem} />
        </ErrorMsg>
      )}

      <Workspace $layout={layout}>
        <Picture $layout={layout}>
          <TeamStage
            teamId={teamId}
            state={state}
            player={open?.player}
            looks={looks}
            savedNumbers={savedNumbers}
          />
        </Picture>
        <Side>
          {open && isDesktop && (
            <PlayerIndex
              state={state}
              savedNumbers={savedNumbers}
              openId={open.player.id}
              onOpenPlayer={(playerId) => goTo({ part, playerId }, "", { replace: true })}
            />
          )}
          {layout === "team" && (
            <TeamCards
              teamId={teamId}
              state={state}
              withRoster={!isDesktop}
              onOpen={(next, list) => goTo({ part: next }, list && sectionHeadingId(list))}
            />
          )}
          {layout === "players" && (
            <FillRoster state={state} savedNumbers={savedNumbers} dispatch={dispatch} />
          )}
        </Side>
        <Main>
          {layout === "name" && (
            <>
              <TeamInfoSection
                state={state}
                isEditMode={!isNew}
                tried={tried}
                isNameTaken={
                  problems.some(({ field }) => field === "ct-name") && !!state.name.trim()
                }
                dispatch={dispatch}
              />
              {isNew && <WholeTeam state={state} takenNames={takenNames} dispatch={dispatch} />}
            </>
          )}
          {layout === "look" && (
            <LookPart
              teamId={teamId}
              generatedColors={team?.autogen ? team.colors : undefined}
              state={state}
              dispatch={dispatch}
            />
          )}
          {hasRosterHere && (
            <RosterSections
              state={state}
              savedNumbers={savedNumbers}
              faulty={faulty}
              pendingPlayerImport={pendingPlayerImport}
              dispatch={dispatch}
              setPendingPlayerImport={setPendingPlayerImport}
              onImportFile={importPlayerFile}
              onOpenPlayer={openPlayer}
              onAddPlayer={addPlayer}
            />
          )}
          {open && (
            <PlayerScreen
              key={open.player.id}
              state={state}
              section={open.section}
              index={open.index}
              isExistingPlayer={existingPlayerIds.has(open.player.id)}
              savedNumber={savedNumbers.get(open.player.id)}
              look={looks.get(open.player.id)}
              tried={tried}
              dispatch={dispatch}
              onExport={exportPlayer}
              onSay={setSaid}
              onRemoved={() =>
                goTo({ part: rosterPart }, sectionHeadingId(open.section), { replace: true })
              }
            />
          )}
        </Main>
      </Workspace>

      <SaveBar>
        {isNew && !open && part === "players" && (
          <SaveBarHint data-testid="custom-team-lock-warning">
            <Icon name="warning" /> Saving locks players’ main ratings.
          </SaveBarHint>
        )}
        <ButtonRow $toEnd={Boolean(open) && !canAddAnother}>
          {isNew && !open && step > 0 && (
            <CancelBtn
              type="button"
              onClick={() => goTo({ part: STEPS[step - 1] })}
              data-testid="custom-team-previous-step"
            >
              Back
            </CancelBtn>
          )}
          {!open && !(isNew && step > 0) && (
            <CancelBtn
              type="button"
              onClick={() => (isChanged ? setAskingToLeave(true) : leave())}
              data-testid="custom-team-cancel-button"
            >
              Cancel
            </CancelBtn>
          )}
          {canAddAnother && (
            <CancelBtn
              type="button"
              onClick={() => addPlayer(open.section)}
              data-testid="custom-team-add-another"
            >
              Add another
            </CancelBtn>
          )}
          {/* A new team can be saved from any step as soon as it is complete. */}
          {(!nextStep || problems.length === 0) && !open && (
            <SaveBtn
              type="button"
              $quiet={Boolean(nextStep)}
              aria-disabled={isSaving}
              onClick={() => void save()}
              data-testid="custom-team-save-button"
            >
              {isSaving ? "Saving…" : "Save Team"}
            </SaveBtn>
          )}
          {nextStep && (
            <SaveBtn
              type="button"
              onClick={() => goTo({ part: nextStep })}
              data-testid="custom-team-next-step"
            >
              Next
            </SaveBtn>
          )}
          {open && (
            <SaveBtn
              type="button"
              onClick={() => goTo({ part: rosterPart })}
              data-testid="custom-team-player-done"
            >
              Done
            </SaveBtn>
          )}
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
