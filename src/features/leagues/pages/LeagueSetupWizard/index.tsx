import * as React from "react";

import { seasonByPlayingTeam } from "@blipit/league";
import { customTeamToDisplayName } from "@feat/customTeams/adapters/customTeamAdapter";
import { saveGeneratedTeams } from "@feat/customTeams/storage/generatedTeams";
import { reportLeagueStarted } from "@feat/league/analytics/leagueReports";
import { generateSeasonTeams } from "@feat/league/autogen/generateSeasonTeams";
import { createSeason, quickStart } from "@feat/league/storage/leagueStore";
import { findPlayingTeams } from "@feat/league/storage/playingTeams";
import { storedTeamIds } from "@feat/league/storage/storedTeams";
import { missingTeamsReason } from "@feat/league/utils/missingTeams";
import {
  DEFAULT_SEASON_NAME,
  freeSeasonName,
  QUICK_START_SEASON_NAME,
  SEASON_NAME_MAX_LENGTH,
  seasonNameOr,
} from "@feat/league/utils/seasonName";
import { useShortRosters } from "@feat/leagues/hooks/useShortRosters";
import { useStoredRecords } from "@feat/leagues/hooks/useStoredRecords";
import { seasonFormatText } from "@feat/leagues/utils/seasonPresets";
import { problemText } from "@feat/space/problemText";
import Icon from "@shared/components/Icon";
import { appLog } from "@shared/utils/logger";
import { useNavigate, useSearchParams } from "react-router";
import { RxDatabaseProvider, useLiveRxQuery } from "rxdb/plugins/react";

import { type BallgameDb, getDb } from "@storage/db";
import type { SeasonRecord, TeamRecord } from "@storage/types";

import { PARITY_LABELS, parityFromSlider } from "../../wizard/parityFromSlider";
import { managedTeamId, plannedDivisions, seasonTeamsRecipe } from "../../wizard/seasonTeams";
import { validateAllSteps, validateWizardStep } from "../../wizard/validateWizardState";
import type { WizardState } from "../../wizard/wizardReducer";
import {
  clearWizardState,
  loadWizardState,
  makeInitialState,
  PLAYOFFS,
  saveWizardState,
  seasonFormatOf,
  stepsOf,
  wizardReducer,
} from "../../wizard/wizardReducer";
import DivisionsStep from "./DivisionsStep";
import FormatStep from "./FormatStep";
import ManagedTeamPicker from "./ManagedTeamPicker";
import {
  ActionButton,
  CheckboxRow,
  ErrorList,
  ErrorText,
  FieldGroup,
  FieldHint,
  FieldLabel,
  FooterActions,
  PlayingIn,
  Progress,
  RadioOption,
  RadioRow,
  RangeInput,
  SecondaryButton,
  SeedInput,
  SeedRow,
  StepContainer,
  StepTitle,
  SummaryKey,
  SummaryTable,
  SummaryValue,
  WizardDialog,
} from "./styles";

// ---------------------------------------------------------------------------
// Step renderers
// ---------------------------------------------------------------------------

const ALL_SEASONS = { selector: {} };

interface OwnTeam {
  id: string;
  name: string;
  /** The league it is playing in, which keeps it out of this one until that season is over. */
  playingIn: string | null;
}

interface Step2Props {
  state: WizardState;
  dispatch: React.Dispatch<Parameters<typeof wizardReducer>[1]>;
  customTeams: OwnTeam[];
  errors: string[];
}

function Step2({ state, dispatch, customTeams, errors }: Step2Props): React.ReactElement {
  const { teams } = seasonFormatOf(state);
  const freeCount = customTeams.filter(({ playingIn }) => playingIn === null).length;
  const parityLabel = PARITY_LABELS[parityFromSlider(state.autogenParity)];
  return (
    <StepContainer>
      <StepTitle>Team Setup</StepTitle>
      <FieldGroup>
        <div>
          <FieldLabel as="div" id="team-mode">
            Team mode
          </FieldLabel>
          <RadioRow role="radiogroup" aria-labelledby="team-mode">
            {(["allAutogen", "mixed", "handpick"] as const).map((mode) => (
              <RadioOption key={mode}>
                <input
                  type="radio"
                  name="teamMode"
                  value={mode}
                  checked={state.teamMode === mode}
                  onChange={() => dispatch({ type: "SET_TEAM_MODE", mode })}
                />
                {mode === "allAutogen" ? "All autogen" : mode === "mixed" ? "Mixed" : "Handpick"}
              </RadioOption>
            ))}
          </RadioRow>
        </div>

        {state.teamMode !== "allAutogen" && (
          <div>
            <FieldLabel>
              {state.teamMode === "handpick"
                ? `Select exactly ${teams} teams`
                : "Select teams to include (rest auto-generated)"}
            </FieldLabel>
            {state.teamMode === "mixed" && (
              <FieldHint>Handpick at least 1 team and at most {teams - 1} teams.</FieldHint>
            )}
            {customTeams.length > 0 && freeCount === 0 && (
              <FieldHint>None of your teams are free. Choose All autogen.</FieldHint>
            )}
            {state.teamMode === "handpick" && freeCount > 0 && freeCount < teams && (
              <FieldHint>
                You have {freeCount} free {freeCount === 1 ? "team" : "teams"}, and this league
                needs {teams}. Choose Mixed to fill the rest with new teams.
              </FieldHint>
            )}
            {freeCount > 0 && (
              <FieldHint>
                A team can play in only one league at a time. A league between seasons can&apos;t
                start its next one while a team of it plays here.
              </FieldHint>
            )}
            {customTeams.length === 0 ? (
              <p style={{ margin: 0, fontSize: "12px", opacity: 0.7 }}>
                No custom teams found. Switch to All autogen.
              </p>
            ) : (
              customTeams.map((team) => (
                <CheckboxRow key={team.id}>
                  <input
                    type="checkbox"
                    checked={state.selectedTeamIds.includes(team.id)}
                    disabled={team.playingIn !== null}
                    onChange={() => dispatch({ type: "TOGGLE_TEAM_SELECT", teamId: team.id })}
                  />
                  <span>
                    {team.name}
                    {team.playingIn !== null && (
                      <PlayingIn>
                        <Icon name="lock" /> Playing in {team.playingIn}
                      </PlayingIn>
                    )}
                  </span>
                </CheckboxRow>
              ))
            )}
          </div>
        )}

        {state.teamMode !== "handpick" && (
          <div>
            <FieldLabel as="div" id="autogen-theme">
              Autogen theme
            </FieldLabel>
            <RadioRow role="radiogroup" aria-labelledby="autogen-theme">
              {(["classic", "scifi", "whimsical", "mix"] as const).map((theme) => (
                <RadioOption key={theme}>
                  <input
                    type="radio"
                    name="autogenTheme"
                    checked={state.autogenTheme === theme}
                    onChange={() => dispatch({ type: "SET_AUTOGEN_THEME", theme })}
                  />
                  {theme.charAt(0).toUpperCase() + theme.slice(1)}
                </RadioOption>
              ))}
            </RadioRow>
            <div style={{ marginTop: "12px" }}>
              <FieldLabel>Team parity ({parityLabel})</FieldLabel>
              <SeedRow>
                <span style={{ fontSize: "12px", opacity: 0.7 }}>Lopsided</span>
                <RangeInput
                  type="range"
                  min={0}
                  max={100}
                  value={state.autogenParity}
                  aria-label="Team parity"
                  aria-valuetext={parityLabel}
                  onChange={(e) =>
                    dispatch({ type: "SET_AUTOGEN_PARITY", parity: Number(e.target.value) })
                  }
                />
                <span style={{ fontSize: "12px", opacity: 0.7 }}>Balanced</span>
              </SeedRow>
            </div>
            <div style={{ marginTop: "12px" }}>
              <FieldLabel>Autogen seed</FieldLabel>
              <SeedRow>
                <SeedInput value={state.autogenSeed} readOnly aria-label="Autogen seed" />
                <SecondaryButton
                  type="button"
                  onClick={() => dispatch({ type: "REROLL_AUTOGEN_SEED" })}
                >
                  Re-roll
                </SecondaryButton>
              </SeedRow>
            </div>
          </div>
        )}
      </FieldGroup>
      {errors.length > 0 && (
        <ErrorList role="status" aria-live="polite">
          {errors.map((err) => (
            <ErrorText key={err}>
              <Icon name="warning" /> {err}
            </ErrorText>
          ))}
        </ErrorList>
      )}
    </StepContainer>
  );
}

interface Step5Props {
  state: WizardState;
  dispatch: React.Dispatch<Parameters<typeof wizardReducer>[1]>;
  errors: string[];
}

function Step5({ state, dispatch, errors }: Step5Props): React.ReactElement {
  return (
    <StepContainer>
      <StepTitle>Season Seed</StepTitle>
      <FieldGroup>
        <div>
          <FieldLabel>Master seed</FieldLabel>
          <SeedRow>
            <SeedInput
              value={state.masterSeed}
              onChange={(e) => dispatch({ type: "SET_MASTER_SEED", seed: e.target.value })}
              aria-label="Master seed"
              data-testid="master-seed-input"
            />
            <SecondaryButton type="button" onClick={() => dispatch({ type: "REROLL_MASTER_SEED" })}>
              Re-roll
            </SecondaryButton>
          </SeedRow>
          <FieldHint>
            The same seed with the same teams and settings gives the same season, playoffs included.
            What you decide as a manager can change it.
          </FieldHint>
        </div>
      </FieldGroup>
      {errors.length > 0 && (
        <ErrorList role="status" aria-live="polite">
          {errors.map((err) => (
            <ErrorText key={err}>
              <Icon name="warning" /> {err}
            </ErrorText>
          ))}
        </ErrorList>
      )}
    </StepContainer>
  );
}

/** "East League: North Division, South Division", a line for each league. */
function DivisionNames({ state }: { state: WizardState }): React.ReactElement {
  const { leagues, divisions } = plannedDivisions(state);
  return (
    <>
      {leagues.map(({ id, name }) => (
        <div key={id}>
          {name}:{" "}
          {divisions
            .filter(({ leagueId }) => leagueId === id)
            .map((division) => division.name)
            .join(", ")}
        </div>
      ))}
    </>
  );
}

interface Step6Props {
  state: WizardState;
  dispatch: React.Dispatch<Parameters<typeof wizardReducer>[1]>;
  errors: string[];
  customTeams: OwnTeam[];
  /** What the league is called when the player leaves the name to us. */
  defaultName: string;
}

function Step6({
  state,
  dispatch,
  errors,
  customTeams,
  defaultName,
}: Step6Props): React.ReactElement {
  const teamModeLabel =
    state.teamMode === "allAutogen"
      ? "All autogenerated"
      : state.teamMode === "mixed"
        ? `Mixed (${state.selectedTeamIds.length} handpicked)`
        : `Handpicked (${state.selectedTeamIds.length} teams)`;

  return (
    <StepContainer>
      <StepTitle>Review &amp; Create</StepTitle>
      <SummaryTable>
        <SummaryKey>Format</SummaryKey>
        <SummaryValue>{seasonFormatText(state)}</SummaryValue>
        <SummaryKey>Playoffs</SummaryKey>
        <SummaryValue>
          {seasonFormatOf(state).hasDivisions
            ? "Four teams of each league"
            : PLAYOFFS[state.playoffFormat].label}
        </SummaryValue>
        {seasonFormatOf(state).hasDivisions && (
          <>
            <SummaryKey>Divisions</SummaryKey>
            <SummaryValue>
              <DivisionNames state={state} />
            </SummaryValue>
          </>
        )}
        <SummaryKey>Teams</SummaryKey>
        <SummaryValue>{teamModeLabel}</SummaryValue>
        {state.teamMode !== "handpick" && (
          <>
            <SummaryKey>Theme</SummaryKey>
            <SummaryValue>
              {state.autogenTheme.charAt(0).toUpperCase() + state.autogenTheme.slice(1)}
            </SummaryValue>
          </>
        )}
        <SummaryKey>Master seed</SummaryKey>
        <SummaryValue>{state.masterSeed || <em>empty</em>}</SummaryValue>
      </SummaryTable>

      <FieldGroup>
        <div>
          <FieldLabel htmlFor="season-name">League name (optional)</FieldLabel>
          <SeedRow>
            <SeedInput
              id="season-name"
              type="text"
              value={state.seasonName}
              maxLength={SEASON_NAME_MAX_LENGTH}
              placeholder={defaultName}
              onChange={(e) => dispatch({ type: "SET_SEASON_NAME", name: e.target.value })}
              data-testid="season-name-field"
            />
          </SeedRow>
        </div>
        <ManagedTeamPicker state={state} dispatch={dispatch} ownTeams={customTeams} />
      </FieldGroup>

      {errors.length > 0 && (
        <ErrorList aria-live="polite" role="status">
          {errors.map((err) => (
            <ErrorText key={err}>
              <Icon name="warning" /> {err}
            </ErrorText>
          ))}
        </ErrorList>
      )}
    </StepContainer>
  );
}

// ---------------------------------------------------------------------------
// Main wizard component
// ---------------------------------------------------------------------------

const STEP_LABELS: Record<WizardState["step"], string> = {
  1: "Format",
  2: "Teams",
  5: "Seed",
  3: "Divisions",
  6: "Review",
};

function LeagueSetupWizardInner(): React.ReactElement {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { records: seasons } = useStoredRecords<SeasonRecord>("seasons", ALL_SEASONS);
  const modeParam = searchParams.get("mode");
  const requestedTeamMode: WizardState["teamMode"] | null =
    modeParam === "allAutogen" ? "allAutogen" : null;

  const customTeamsQuery = React.useMemo(() => ({ selector: {} }), []);
  const { results: customTeamResults } = useLiveRxQuery<TeamRecord>({
    collection: "teams",
    query: customTeamsQuery,
  });
  const customTeams = React.useMemo((): OwnTeam[] => {
    const seasonOf = seasonByPlayingTeam(seasons);
    return customTeamResults
      .map((d) => d.toJSON() as unknown as TeamRecord)
      .filter((team) => team.metadata?.archived !== true)
      .map((team) => ({
        id: team.id,
        name: customTeamToDisplayName(team),
        playingIn: seasonOf.get(team.id)?.name ?? null,
      }))
      .sort((a, b) => Number(a.playingIn !== null) - Number(b.playingIn !== null));
  }, [customTeamResults, seasons]);

  const [state, dispatch] = React.useReducer(wizardReducer, undefined, () => {
    const draft = loadWizardState();
    if (draft && !requestedTeamMode) return draft;
    return wizardReducer(draft ?? makeInitialState(), {
      type: "SET_TEAM_MODE",
      mode: "allAutogen",
    });
  });

  const defaultName = freeSeasonName(
    state.teamMode === "allAutogen" ? QUICK_START_SEASON_NAME : DEFAULT_SEASON_NAME,
    seasons.map(({ name }) => name),
  );

  // A setup is kept while the player looks elsewhere, and a chosen team may be deleted there or
  // start to play in another league. Asked directly, because the live query has no teams yet when it first says that it is done loading.
  React.useEffect(() => {
    let cancelled = false;
    getDb()
      .then(async (db) => {
        const teams = await db.teams.find().exec();
        const active = await db.seasons.find({ selector: { status: "active" } }).exec();
        const seasonOf = seasonByPlayingTeam(active.map((doc) => doc.toJSON() as SeasonRecord));
        if (cancelled) return;
        const onOffer = teams.filter(
          ({ id, metadata }) => metadata?.archived !== true && !seasonOf.has(id),
        );
        dispatch({ type: "KEEP_TEAMS", teamIds: onOffer.map(({ id }) => id) });
      })
      .catch((err: unknown) => appLog.error("[LeagueSetupWizard] could not check teams:", err));
    return () => {
      cancelled = true;
    };
  }, []);

  const [creating, setCreating] = React.useState(false);
  const [createError, setCreateError] = React.useState<string | null>(null);
  const { askAboutRosters, question } = useShortRosters();

  React.useEffect(() => {
    saveWizardState(state);
  }, [state]);

  const handleClose = React.useCallback(() => {
    navigate(-1);
  }, [navigate]);

  const handleCreateSeason = React.useCallback(async () => {
    setCreateError(null);
    setCreating(true);
    try {
      let season;
      if (state.teamMode === "allAutogen") {
        season = await quickStart({
          masterSeed: state.masterSeed,
          seasonName: seasonNameOr(state.seasonName, defaultName),
          autogenSeed: state.autogenSeed,
          dhEnabled: true,
          playoffFormat: state.playoffFormat,
          format: { preset: state.preset, seasonLength: state.seasonLength },
          autogenOptions: {
            count: seasonFormatOf(state).teams,
            theme: state.autogenTheme,
            parity: parityFromSlider(state.autogenParity),
          },
          divisionSetup: state.divisionSetup,
          managedTeamIndex:
            state.managedTeam?.kind === "generated" ? state.managedTeam.index : null,
        });
      } else {
        // Mixed or handpick: selectedTeamIds are the user's custom teams.
        // For mixed mode, fill remaining slots with autogenerated teams.
        const db = await getDb();
        const allTeamIds = [...state.selectedTeamIds];

        // Before any team is generated, so that a refused season leaves none behind.
        const storedIds = await storedTeamIds(db, allTeamIds);
        const problem = missingTeamsReason(allTeamIds.map((id) => ({ exists: storedIds.has(id) })));
        if (problem) {
          dispatch({ type: "KEEP_TEAMS", teamIds: [...storedIds] });
          throw new Error(problem);
        }
        const { playingIds, problem: playingProblem } = await findPlayingTeams(db, allTeamIds);
        if (playingProblem) {
          const free = allTeamIds.filter((id) => !playingIds.includes(id));
          dispatch({ type: "KEEP_TEAMS", teamIds: free });
          throw new Error(playingProblem);
        }
        // Also before, so that going back to the setup leaves no team behind.
        if (!(await askAboutRosters(allTeamIds, "Create League"))) {
          setCreating(false);
          return;
        }

        const recipe = seasonTeamsRecipe(state);
        if (recipe) {
          const generated = generateSeasonTeams(recipe);
          allTeamIds.push(...(await saveGeneratedTeams(db, generated, allTeamIds)));
        }

        season = await createSeason({
          name: seasonNameOr(state.seasonName, defaultName),
          masterSeed: state.masterSeed,
          preset: state.preset,
          seasonLength: state.seasonLength,
          leagues: state.leagues.map((l) => ({
            id: l.id,
            name: l.name,
            teamIds: allTeamIds,
            dhEnabled: true,
          })),
          divisionSetup: state.divisionSetup,
          userCustomTeamId: managedTeamId(state, allTeamIds),
          playoffFormat: state.playoffFormat,
        });
      }
      reportLeagueStarted(season, state.teamMode === "allAutogen" ? "generated" : "picked");
      clearWizardState();
      navigate(`/leagues/${season.id}`);
    } catch (err) {
      setCreateError(problemText(err, "Failed to create the league."));
      setCreating(false);
    }
  }, [state, defaultName, navigate, askAboutRosters]);

  const step6Errors = React.useMemo(
    () => (state.step === 6 ? validateAllSteps(state) : []),
    [state],
  );
  const currentStepErrors = React.useMemo(() => validateWizardStep(state), [state]);

  const changeStep = (type: "PREV_STEP" | "NEXT_STEP") => {
    // An old problem must not block the Create button once the player has been to fix it.
    setCreateError(null);
    dispatch({ type });
  };

  const isFirstStep = state.step === 1;
  const isLastStep = state.step === 6;

  const footer = (
    <FooterActions>
      <SecondaryButton
        type="button"
        onClick={() => changeStep("PREV_STEP")}
        disabled={isFirstStep || creating}
      >
        ← Back
      </SecondaryButton>
      {isLastStep ? (
        <ActionButton
          type="button"
          onClick={handleCreateSeason}
          disabled={creating || createError !== null || step6Errors.length > 0}
          data-testid="create-season-button"
        >
          {creating ? "Creating…" : "Create League"}
        </ActionButton>
      ) : (
        <ActionButton
          type="button"
          data-testid="wizard-next-button"
          onClick={() => changeStep("NEXT_STEP")}
          disabled={creating || currentStepErrors.length > 0}
        >
          Next →
        </ActionButton>
      )}
    </FooterActions>
  );

  const steps = stepsOf(state);
  const position = steps.indexOf(state.step);
  const title = `New League · ${position + 1} of ${steps.length}`;
  const progressRef = React.useRef<HTMLOListElement>(null);
  const previousStep = React.useRef(state.step);
  React.useLayoutEffect(() => {
    if (previousStep.current === state.step) return;
    previousStep.current = state.step;
    const progress = progressRef.current;
    if (progress?.parentElement) progress.parentElement.scrollTop = 0;
    progress?.focus({ preventScroll: true });
  }, [state.step]);

  const stepContent = (() => {
    switch (state.step) {
      case 1:
        return <FormatStep state={state} dispatch={dispatch} />;
      case 2:
        return (
          <Step2
            state={state}
            dispatch={dispatch}
            customTeams={customTeams}
            errors={currentStepErrors}
          />
        );
      case 5:
        return <Step5 state={state} dispatch={dispatch} errors={currentStepErrors} />;
      case 3:
        return (
          <DivisionsStep
            state={state}
            dispatch={dispatch}
            ownTeams={customTeams}
            errors={currentStepErrors}
          />
        );
      case 6:
        return (
          <Step6
            state={state}
            dispatch={dispatch}
            errors={[...(createError !== null ? [createError] : []), ...step6Errors]}
            customTeams={customTeams}
            defaultName={defaultName}
          />
        );
      default:
        return null;
    }
  })();

  return (
    <div data-testid="league-setup-wizard">
      <WizardDialog
        $wide={state.step === 3}
        title={title}
        onClose={handleClose}
        open
        footer={footer}
      >
        <Progress
          ref={progressRef}
          tabIndex={-1}
          aria-label={`League setup, step ${position + 1} of ${steps.length}, ${STEP_LABELS[state.step]}`}
        >
          {steps.map((step, index) => (
            <li key={step} aria-current={step === state.step ? "step" : undefined}>
              {index < position ? (
                <button
                  type="button"
                  disabled={creating}
                  onClick={() => {
                    for (let i = position; i > index; i--) changeStep("PREV_STEP");
                  }}
                >
                  {STEP_LABELS[step]}
                </button>
              ) : (
                STEP_LABELS[step]
              )}
            </li>
          ))}
        </Progress>
        {stepContent}
      </WizardDialog>
      {question}
    </div>
  );
}

export default function LeagueSetupWizard(): React.ReactElement {
  const [db, setDb] = React.useState<BallgameDb | null>(null);

  React.useEffect(() => {
    getDb()
      .then(setDb)
      .catch((err: unknown) => appLog.error("[LeagueSetupWizard] DB init failed:", err));
  }, []);

  if (!db) {
    return (
      <div data-testid="league-setup-wizard" style={{ padding: "24px" }}>
        Loading…
      </div>
    );
  }

  return (
    <RxDatabaseProvider
      database={db as unknown as Parameters<typeof RxDatabaseProvider>[0]["database"]}
    >
      <LeagueSetupWizardInner />
    </RxDatabaseProvider>
  );
}
