import * as React from "react";
import { flushSync } from "react-dom";

import { DEMO_TEAMS } from "@feat/customTeams/generation/demoTeams";
import { CustomTeamLockedError } from "@feat/customTeams/storage/errors";
import { problemText } from "@feat/space/problemText";
import ConfirmWindow from "@shared/components/ConfirmWindow";
import Icon from "@shared/components/Icon";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";
import { useMediaQuery } from "@shared/hooks/useMediaQuery";
import { sendEvent } from "@shared/utils/analytics";
import { mq } from "@shared/utils/mediaQueries";
import { NO_SHIRT_NUMBERS, teamShirtNumbers } from "@shared/utils/teamShirtNumbers";

import type { PlayerLook, TeamWithRoster } from "@storage/types";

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
import { nameOf } from "./InfoPanel";
import { LookPart } from "./LookPart";
import { LooksWindow } from "./LooksWindow";
import { positionName } from "./playerConstants";
import { PlayerIndex } from "./PlayerIndex";
import { PlayerMenu } from "./PlayerMenu";
import { openButtonId } from "./PlayerRow";
import { PlayerScreen } from "./PlayerScreen";
import { PictureButton, PictureMessage, Toast } from "./playerStyles";
import { rolled } from "./randomLooks";
import { RosterSections, sectionHeadingId } from "./RosterSections";
import { StepNav } from "./StepNav";
import {
  ButtonRow,
  CancelBtn,
  EditorContainer,
  EditorKicker,
  EditorTitle,
  ErrorMsg,
  GenerateBtn,
  KeptNote,
  NextBtn,
  PlayerBar,
  SaveBar,
  SaveBtn,
  SquareBtn,
} from "./styles";
import { changesTo, problemsOf, updatesFor } from "./teamChanges";
import { TeamInfoSection } from "./TeamInfoSection";
import { TeamStage } from "./TeamStage";
import type { EditorPart, EditorPlace } from "./useEditorPlace";
import { STEPS, useEditorPlace } from "./useEditorPlace";
import { useKeptMascot } from "./useKeptMascot";
import { usePlayerLooks } from "./usePlayerLooks";
import { usePlayerView } from "./usePlayerView";
import { useTeamDraft } from "./useTeamDraft";
import { useTeamLock } from "./useTeamLock";
import {
  EditorHeader,
  HeaderButton,
  HeaderText,
  Main,
  Picture,
  RosterBar,
  RosterSwitch,
  Scroller,
  Side,
  SrOnly,
  Workspace,
} from "./workspaceStyles";

type Props = {
  /** Existing team to edit. Undefined means create-new mode. */
  team?: TeamWithRoster;
  /** The way back to the list of teams, which keeps what isn't saved as a draft. */
  onLeave: () => void;
  onCareerStats?: () => void;
  onSave: (id: string) => void;
  onCancel: () => void;
};

const TITLE_ID = "team-editor-title";
const ERRORS_ID = "team-editor-errors";
const SECTIONS: readonly RosterSection[] = ["lineup", "bench", "pitchers"];
const SECTION_NAMES: Record<RosterSection, string> = {
  lineup: "Lineup",
  bench: "Bench",
  pitchers: "Pitchers",
};

const saveErrorText = (error: unknown): string => {
  if (error instanceof CustomTeamLockedError)
    return "This team is in an active season, so its names and roster can't change until the season ends. To save only its colors, logo or jersey, first change the names and players back, or press Cancel and pick just those again.";
  return problemText(error, "Save failed.");
};

const TOAST_MS = 5000;

const isDemoTeam = (teamId: string): boolean => DEMO_TEAMS.some(({ demoId }) => demoId === teamId);

const CustomTeamEditor: React.FunctionComponent<Props> = ({
  team,
  onLeave,
  onCareerStats,
  onSave,
  onCancel,
}) => {
  const isNew = !team;
  const {
    teamId,
    state: draft,
    savedState,
    dispatch,
    undo,
    redo,
    lastStep,
    nextStep: redoStep,
    isChanged,
    wasKept,
    startOver,
    isSaved,
    forget,
  } = useTeamDraft(team);
  const { state, resolve: resolveKeptMascot } = useKeptMascot(teamId, draft, team && savedState);
  const { createTeam, updateTeam, teams: allTeams } = useCustomTeams();
  const isDesktop = useMediaQuery(mq.desktop);
  const looks = usePlayerLooks(teamId, state);
  const place = useEditorPlace(isNew ? "name" : "players");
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
  const isLocked = useTeamLock(team?.id);
  /** The list in view where there is no room for all three. */
  const [list, setList] = React.useState<RosterSection>("lineup");
  const openSection = open?.section;
  React.useEffect(() => {
    if (openSection) setList(openSection);
  }, [openSection]);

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
  const openPlayer = (playerId: string) => goTo({ part: open ? part : "players", playerId });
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
    view.openTab("info");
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
  const openProblem = ({ part: where, playerId, field, list: wanted, tab }: EditorProblem) => {
    if (playerId) {
      view.openTab(tab ?? "info");
      openPlayer(playerId);
      return;
    }
    // Its heading has to be there before it can get the focus.
    flushSync(() => setList(wanted ?? "lineup"));
    goTo({ part: where }, field ?? sectionHeadingId(wanted ?? "lineup"));
  };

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
  const [askingToLock, setAskingToLock] = React.useState(false);
  const pressSave = () => {
    if (problems.length > 0) {
      setTried(true);
      dispatch({ type: "SET_ERROR", error: "" });
      setFailures((n) => n + 1);
    } else if (isNew) setAskingToLock(true);
    else void save();
  };
  const save = async () => {
    // A second tap would save the team again, or bring its draft back.
    if (isSaved.current) return;
    setAskingToLock(false);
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

  // ── The open player, and changes to many ────────────────────────────────────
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

  const isExistingPlayer = open !== undefined && existingPlayerIds.has(open.player.id);
  const view = usePlayerView({
    state,
    player: open?.player,
    looks,
    savedNumbers,
    isExistingPlayer,
    isLocked,
  });
  const [openWindow, setOpenWindow] = React.useState<"menu" | "roll" | "copy" | "remove">();
  const closeWindow = () => setOpenWindow(undefined);

  /** What was just undone or changed for many. It goes by itself. */
  const [toast, setToast] = React.useState<{ text: string; offers: "undo" | "redo" }>();
  React.useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(undefined), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);
  /** One step back or forth, and to the player it was about. */
  const takeStep = (back: boolean) => {
    const one = back ? lastStep : redoStep;
    if (!one) return;
    if (back) undo();
    else redo();
    const text = `${back ? "Undone" : "Done again"}: ${one.what}`;
    setSaid(text);
    setToast({ text, offers: back ? "redo" : "undo" });
    if (openId && one.playerId && one.playerId !== openId)
      goTo({ part, playerId: one.playerId }, "", { replace: true });
  };

  const roll = () => {
    if (!open || !view.part || !view.look) return;
    const taken = [...looks].flatMap(([id, { face }]) => (id === open.player.id ? [] : [face]));
    dispatch({
      type: "UPDATE_PLAYER",
      section: open.section,
      index: open.index,
      player: { look: rolled(view.look, view.part, { taken }) },
      picked: view.part,
    });
  };
  const changeMany = (next: Record<string, PlayerLook>, what: string) => {
    dispatch({ type: "SET_LOOKS", looks: next, what });
    setToast({ text: `Changed ${what}`, offers: "undo" });
  };
  const putBack = () => {
    closeWindow();
    if (!open || !view.before) return;
    const { id, name } = open.player;
    dispatch({
      type: "SET_LOOKS",
      looks: { [id]: view.before },
      what: `the look of ${name.trim() || "the new player"}`,
      unpicked: id,
    });
  };
  const removePlayer = () => {
    closeWindow();
    if (!open) return;
    const { section, index, player } = open;
    dispatch({ type: "REMOVE_PLAYER", section, index });
    setSaid(`${nameOf(player)} is removed.`);
    setToast({ text: `${nameOf(player)} is removed`, offers: "undo" });
    goTo({ part: "players" }, sectionHeadingId(section), { replace: true });
  };

  // ── What is on the page ─────────────────────────────────────────────────────
  const step = STEPS.findIndex((one) => one === part);
  const nextStep = isNew && !open ? STEPS[step + 1] : undefined;
  const next = open && everyone[at + 1]?.player;
  const previous = open && everyone[at - 1]?.player;
  const canAddAnother =
    open?.player.id === addedId && !(open.section === "lineup" && state.lineup.length >= 9);
  const unfinished = new Set<EditorPart>(
    // The name comes first, so later steps are the ones it is missing from.
    isNew && listTeamInfoProblems(state).length > 0 ? ["name"] : [],
  );
  const openName = open && (open.player.name.trim() || "New player");
  const teamName = [state.city, state.name].map((text) => text.trim()).filter(Boolean);
  const title = openName ?? (teamName.join(" ") || "New team");
  const subtitle = (): string => {
    if (open) {
      const { id, position, jerseyNumber } = open.player;
      const number = jerseyNumber ?? savedNumbers.get(id);
      return [
        positionName(position),
        number === undefined ? "" : `#${number}`,
        `${at + 1} of ${everyone.length}`,
      ]
        .filter(Boolean)
        .join(", ");
    }
    if (isLocked) return "In a season. Players can’t change until it ends.";
    if (isNew) return "New team";
    return isDemoTeam(teamId) ? "Demo team" : "Edit team";
  };

  // Keep Tab stops in view without moving a tap target before its click completes.
  const keyboardFocus = React.useRef(false);
  const noteKeyboardFocus = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.key === "Tab") keyboardFocus.current = true;
  };
  const notePointerFocus = () => {
    keyboardFocus.current = false;
  };
  const keepKeyboardFocusVisible = (event: React.FocusEvent<HTMLElement>) => {
    if (!isDesktop && keyboardFocus.current) {
      event.target.scrollIntoView({ block: "nearest", inline: "nearest" });
    }
  };

  /** Above the page on a desktop, and on top of what scrolls elsewhere. */
  const notes = (
    <>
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
    </>
  );
  const notesHere = isDesktop ? null : notes;

  return (
    <EditorContainer
      onKeyDownCapture={noteKeyboardFocus}
      onPointerDownCapture={notePointerFocus}
      onFocusCapture={keepKeyboardFocusVisible}
    >
      <SrOnly role="status" data-testid="team-editor-said">
        {said}
      </SrOnly>
      <EditorHeader>
        {open ? (
          <HeaderButton
            type="button"
            aria-label="Back to the players"
            onClick={() => goTo({ part: "players" })}
            data-testid="team-editor-back"
          >
            <Icon name="back" size={22} />
          </HeaderButton>
        ) : (
          <HeaderButton
            type="button"
            aria-label="Back to team list"
            onClick={onLeave}
            data-testid="manage-teams-editor-back-button"
          >
            <Icon name="back" size={22} />
          </HeaderButton>
        )}
        <HeaderText>
          <EditorTitle id={TITLE_ID} tabIndex={-1} data-testid="team-editor-title">
            {title}
          </EditorTitle>
          <EditorKicker role={open ? "status" : undefined}>{subtitle()}</EditorKicker>
        </HeaderText>
        {onCareerStats && isDesktop && !open && (
          <GenerateBtn
            type="button"
            onClick={onCareerStats}
            data-testid="manage-teams-editor-career-stats-button"
          >
            Career Stats
          </GenerateBtn>
        )}
        <HeaderButton
          type="button"
          aria-label={lastStep ? `Undo ${lastStep.what}` : "Undo"}
          disabled={!lastStep}
          onClick={() => takeStep(true)}
          data-testid="team-editor-undo"
        >
          <Icon name="undo" size={22} />
        </HeaderButton>
        {(isDesktop || !open) && (
          <HeaderButton
            type="button"
            aria-label={redoStep ? `Redo ${redoStep.what}` : "Redo"}
            disabled={!redoStep}
            onClick={() => takeStep(false)}
            data-testid="team-editor-redo"
          >
            <Icon name="redo" size={22} />
          </HeaderButton>
        )}
        {open && !isLocked && (
          <HeaderButton
            type="button"
            aria-label={`More for ${openName}`}
            onClick={() => setOpenWindow("menu")}
            data-testid="team-editor-player-menu"
          >
            <Icon name="more" size={22} />
          </HeaderButton>
        )}
      </EditorHeader>
      {!open && (
        <StepNav
          step={part}
          isGuide={isNew}
          unfinished={unfinished}
          onOpen={(wanted) => goTo({ part: wanted })}
        />
      )}
      {isDesktop && notes}

      <Workspace $layout={layout}>
        <Picture $layout={layout}>
          <TeamStage
            teamId={teamId}
            state={state}
            player={open?.player}
            looks={view.shownLooks}
            savedNumbers={savedNumbers}
            shot={view.shot}
            withBat={view.withBat}
          >
            {open && (
              <>
                <PictureMessage role="status" data-testid="picture-message">
                  {view.message}
                </PictureMessage>
                {view.part && view.look && !isLocked && (
                  <PictureButton
                    type="button"
                    $side="left"
                    onClick={roll}
                    data-testid="roll-look-button"
                  >
                    <Icon name="random" /> Random {view.part}
                  </PictureButton>
                )}
                {view.part && view.isLookChanged && (
                  <PictureButton
                    type="button"
                    $side="right"
                    aria-pressed={view.showsBefore}
                    onClick={view.toggleBefore}
                    data-testid="show-before-button"
                  >
                    {view.showsBefore ? "Show now" : "Show before"}
                  </PictureButton>
                )}
              </>
            )}
          </TeamStage>
        </Picture>
        {isDesktop && (
          <Side>
            {open && (
              <PlayerIndex
                state={state}
                savedNumbers={savedNumbers}
                openId={open.player.id}
                onOpenPlayer={(playerId) => goTo({ part, playerId }, "", { replace: true })}
              />
            )}
            {layout === "players" && !isLocked && (
              <FillRoster state={state} savedNumbers={savedNumbers} dispatch={dispatch} />
            )}
          </Side>
        )}
        <Main>
          {layout === "name" && (
            <Scroller>
              {notesHere}
              <TeamInfoSection
                state={state}
                isEditMode={!isNew}
                isLocked={isLocked}
                tried={tried}
                isNameTaken={
                  problems.some(({ field }) => field === "ct-name") && !!state.name.trim()
                }
                dispatch={dispatch}
              />
              {isNew && <WholeTeam state={state} takenNames={takenNames} dispatch={dispatch} />}
            </Scroller>
          )}
          {layout === "look" && (
            <LookPart
              teamId={teamId}
              generatedColors={team?.autogen ? team.colors : undefined}
              state={state}
              dispatch={dispatch}
            >
              {notesHere}
            </LookPart>
          )}
          {layout === "players" && (
            <>
              <RosterBar>
                {!isDesktop &&
                  SECTIONS.map((section) => (
                    <RosterSwitch
                      key={section}
                      type="button"
                      aria-pressed={section === list}
                      onClick={() => setList(section)}
                      data-testid={`roster-switch-${section}`}
                    >
                      {SECTION_NAMES[section]} {state[section].length}
                    </RosterSwitch>
                  ))}
                {!isLocked && everyone.length > 0 && (
                  <GenerateBtn
                    type="button"
                    aria-label="New looks for many players"
                    onClick={() => setOpenWindow("roll")}
                    data-testid="roll-many-button"
                  >
                    <Icon name="random" />
                    {isDesktop && " New looks"}
                  </GenerateBtn>
                )}
              </RosterBar>
              <Scroller>
                {notesHere}
                {!isDesktop && !isLocked && (
                  <FillRoster state={state} savedNumbers={savedNumbers} dispatch={dispatch} />
                )}
                <RosterSections
                  only={isDesktop ? undefined : list}
                  state={state}
                  savedNumbers={savedNumbers}
                  faulty={faulty}
                  looks={looks}
                  isLocked={isLocked}
                  dispatch={dispatch}
                  onOpenPlayer={openPlayer}
                  onAddPlayer={addPlayer}
                />
              </Scroller>
            </>
          )}
          {open && (
            <PlayerScreen
              key={open.player.id}
              state={state}
              section={open.section}
              index={open.index}
              tab={view.tab}
              onOpenTab={view.openTab}
              isExistingPlayer={isExistingPlayer}
              isLocked={isLocked}
              look={view.look}
              looks={looks}
              savedNumbers={savedNumbers}
              tried={tried}
              dispatch={dispatch}
              onShowGear={view.showGear}
              onSay={setSaid}
            >
              {notesHere}
            </PlayerScreen>
          )}
        </Main>
      </Workspace>

      <SaveBar>
        {toast && (
          <Toast data-testid="team-editor-toast">
            {toast.text}
            <button type="button" onClick={() => takeStep(toast.offers === "undo")}>
              {toast.offers === "undo" ? "Undo" : "Redo"}
            </button>
          </Toast>
        )}
        {open ? (
          <PlayerBar>
            <CancelBtn
              type="button"
              onClick={() => goTo({ part: "players" })}
              data-testid="custom-team-player-done"
            >
              Done
            </CancelBtn>
            {canAddAnother ? (
              <NextBtn
                type="button"
                onClick={() => addPlayer(open.section)}
                data-testid="custom-team-add-another"
              >
                Add another
              </NextBtn>
            ) : (
              <>
                <SquareBtn
                  type="button"
                  disabled={!previous}
                  aria-label={
                    previous
                      ? `Previous player: ${previous.name.trim() || "New player"}`
                      : "Previous player"
                  }
                  onClick={() => openNeighbor(-1)}
                  data-testid="previous-player"
                >
                  <Icon name="back" size={20} />
                </SquareBtn>
                <NextBtn
                  type="button"
                  disabled={!next}
                  onClick={() => openNeighbor(1)}
                  data-testid="next-player"
                >
                  {next ? "Next" : "Last player"}
                  {next && <small>{next.name.trim() || "New player"}</small>}
                </NextBtn>
              </>
            )}
          </PlayerBar>
        ) : (
          <ButtonRow>
            {isNew && step > 0 ? (
              <CancelBtn
                type="button"
                onClick={() => goTo({ part: STEPS[step - 1] })}
                data-testid="custom-team-previous-step"
              >
                Back
              </CancelBtn>
            ) : (
              <CancelBtn
                type="button"
                onClick={() => (isChanged ? setAskingToLeave(true) : leave())}
                data-testid="custom-team-cancel-button"
              >
                Cancel
              </CancelBtn>
            )}
            {/* A new team can be saved from any step as soon as it is complete. */}
            {(!nextStep || problems.length === 0) && (
              <SaveBtn
                type="button"
                $quiet={Boolean(nextStep)}
                aria-disabled={isSaving}
                onClick={pressSave}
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
          </ButtonRow>
        )}
      </SaveBar>
      {(openWindow === "roll" || openWindow === "copy") && (
        <LooksWindow
          state={state}
          looks={looks}
          copyFrom={openWindow === "copy" ? open?.player : undefined}
          onChange={changeMany}
          onClose={closeWindow}
        />
      )}
      {openWindow === "menu" && openName && (
        <PlayerMenu
          name={openName}
          canPutBack={view.isLookChanged}
          onCopyGear={() => setOpenWindow("copy")}
          onPutBack={putBack}
          onRemove={() => setOpenWindow("remove")}
          onClose={closeWindow}
        />
      )}
      {openWindow === "remove" && open && (
        <ConfirmWindow
          title={`Remove ${nameOf(open.player)}?`}
          goAhead="Remove"
          wayOut="Cancel"
          onClose={closeWindow}
          onGoAhead={removePlayer}
        >
          They leave this team once you save it.
        </ConfirmWindow>
      )}
      {askingToLock && (
        <ConfirmWindow
          title="Save and lock the ratings?"
          goAhead="Save Team"
          wayOut="Keep editing"
          isSafe
          onClose={() => setAskingToLock(false)}
          onGoAhead={() => void save()}
        >
          Contact, power, speed and the pitchers’ three main ratings can’t change after this. Names,
          positions and looks still can.
        </ConfirmWindow>
      )}
      {askingToLeave && (
        <ConfirmWindow
          title={team ? "Discard your changes?" : "Discard this team?"}
          goAhead="Discard"
          wayOut="Keep editing"
          onClose={() => setAskingToLeave(false)}
          onGoAhead={leave}
        >
          {team
            ? "What you changed since the last save is lost."
            : "It isn’t saved yet, so everything you entered is lost."}
        </ConfirmWindow>
      )}
    </EditorContainer>
  );
};

export default CustomTeamEditor;
