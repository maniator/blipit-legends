import {
  autogenVersionFor,
  type DivisionSetup,
  drawDivisionOrder,
  FINAL_FORMAT,
  findSeasonFormat,
  FOUR_TEAM_FORMAT,
  SEASON_FORMATS,
  type SeasonFormat,
} from "@blipit/league";

import { generateSeed } from "@storage/generateId";

import { parityFromSlider } from "./parityFromSlider";

export interface WizardLeague {
  id: string;
  name: string;
}

/** Who the player manages: a team of their own, one that is still to be generated, or nobody. */
export type ManagedTeam =
  | { kind: "own"; teamId: string }
  | { kind: "generated"; index: number }
  | { kind: "nobody" };

export type PlayoffChoice = typeof FINAL_FORMAT | typeof FOUR_TEAM_FORMAT;

/** The answers to "How is the title decided?". */
export const PLAYOFFS: Record<PlayoffChoice, { label: string; hint: string }> = {
  [FINAL_FORMAT]: {
    label: "The final",
    hint: "First and second place play a best of three for the title.",
  },
  [FOUR_TEAM_FORMAT]: {
    label: "Four-team playoffs",
    hint: "The top four play two semifinals, best of three. The winners play a best of five for the title.",
  },
};

export interface WizardState {
  _v: 1;
  /** 1 format, 2 teams, 5 seed, 3 divisions (only for a format that has them), 6 review. */
  step: 1 | 2 | 3 | 5 | 6;
  preset: SeasonFormat["preset"];
  seasonLength: SeasonFormat["seasonLength"];
  playoffFormat: PlayoffChoice;
  /** Empty when the player leaves the name to us. */
  seasonName: string;
  leagueCount: 1 | 2;
  leagues: WizardLeague[];
  teamMode: "handpick" | "mixed" | "allAutogen";
  selectedTeamIds: string[];
  autogenTheme: "classic" | "scifi" | "whimsical" | "mix";
  autogenParity: number;
  autogenSeed: string;
  masterSeed: string;
  /** Null until the player has chosen. Just watching is a choice too. */
  managedTeam: ManagedTeam | null;
  /** Teams are counted as in the season: the player's own, then the generated ones. */
  divisionSetup: DivisionSetup;
}

export type WizardAction =
  | ({ type: "SET_FORMAT" } & Pick<SeasonFormat, "preset" | "seasonLength">)
  | { type: "SET_LEAGUE_COUNT"; count: 1 | 2 }
  | { type: "SET_PLAYOFF_FORMAT"; playoffFormat: PlayoffChoice }
  | { type: "SET_TEAM_MODE"; mode: WizardState["teamMode"] }
  | { type: "TOGGLE_TEAM_SELECT"; teamId: string }
  /** Drops chosen teams that are not among these: they have no checkbox to untick. */
  | { type: "KEEP_TEAMS"; teamIds: string[] }
  | { type: "SET_AUTOGEN_THEME"; theme: WizardState["autogenTheme"] }
  | { type: "SET_AUTOGEN_PARITY"; parity: number }
  | { type: "REROLL_AUTOGEN_SEED" }
  | { type: "AUTOFILL_TEAM_SLOTS" }
  | { type: "SET_MASTER_SEED"; seed: string }
  | { type: "REROLL_MASTER_SEED" }
  | { type: "GO_TO_STEP"; step: WizardState["step"] }
  | { type: "NEXT_STEP" }
  | { type: "PREV_STEP" }
  | { type: "SET_MANAGED_TEAM"; managedTeam: ManagedTeam }
  | { type: "SET_SEASON_NAME"; name: string }
  /** Two teams, by their place in the season, trade divisions. */
  | { type: "SWAP_TEAMS"; places: [number, number] }
  | { type: "REDRAW_DIVISIONS" }
  /** `id` is that of a league or a division. */
  | { type: "SET_DIVISION_NAME"; id: string; name: string }
  | { type: "RESET" };

const STEP_ORDER: Array<WizardState["step"]> = [1, 2, 5, 3, 6];

const DEFAULT_LEAGUES: WizardLeague[] = [{ id: "league_0", name: "League" }];

export function makeInitialState(): WizardState {
  return {
    _v: 1,
    step: 1,
    preset: "mini",
    seasonLength: "sprint",
    playoffFormat: FINAL_FORMAT,
    seasonName: "",
    leagueCount: 1,
    leagues: DEFAULT_LEAGUES,
    teamMode: "mixed",
    selectedTeamIds: [],
    autogenTheme: "classic",
    autogenParity: 50,
    autogenSeed: generateSeed(),
    masterSeed: generateSeed(),
    managedTeam: null,
    divisionSetup: { order: null, names: {} },
  };
}

export const seasonFormatOf = ({ preset, seasonLength }: WizardState): SeasonFormat =>
  findSeasonFormat(preset, seasonLength) ?? SEASON_FORMATS[0];

/** How many teams are generated to fill the season. */
export function generatedTeamCount(state: WizardState): number {
  const { teamMode, selectedTeamIds } = state;
  const { teams } = seasonFormatOf(state);
  if (teamMode === "allAutogen") return teams;
  if (teamMode === "handpick") return 0;
  return Math.max(0, teams - selectedTeamIds.length);
}

/** The player's own teams in the season, which come before the generated ones. */
export const ownTeamIds = ({ teamMode, selectedTeamIds }: WizardState): string[] =>
  teamMode === "allAutogen" ? [] : selectedTeamIds;

/** Which team is where, as `DivisionSetup.order` has it: the player's choice or the draw. */
const divisionOrderOf = (state: WizardState): number[] =>
  state.divisionSetup.order ?? drawDivisionOrder(seasonFormatOf(state).teams, state.masterSeed);

export const stepsOf = (state: WizardState): Array<WizardState["step"]> =>
  seasonFormatOf(state).hasDivisions ? STEP_ORDER : STEP_ORDER.filter((step) => step !== 3);

function stepBeside(state: WizardState, offset: 1 | -1): WizardState["step"] {
  const steps = stepsOf(state);
  return steps[steps.indexOf(state.step) + offset] ?? state.step;
}

function buildLeagues(count: 1 | 2, existing: WizardLeague[]): WizardLeague[] {
  const leagues: WizardLeague[] = [];
  for (let i = 0; i < count; i++) {
    leagues.push(existing[i] ?? { id: `league_${i}`, name: `League ${i + 1}` });
  }
  return leagues;
}

function applyAction(state: WizardState, action: WizardAction): WizardState {
  switch (action.type) {
    case "SET_LEAGUE_COUNT": {
      return {
        ...state,
        leagueCount: action.count,
        leagues: buildLeagues(action.count, state.leagues),
      };
    }
    case "SET_PLAYOFF_FORMAT": {
      return { ...state, playoffFormat: action.playoffFormat };
    }
    case "SET_FORMAT": {
      return { ...state, preset: action.preset, seasonLength: action.seasonLength };
    }
    case "SET_TEAM_MODE": {
      return { ...state, teamMode: action.mode };
    }
    case "TOGGLE_TEAM_SELECT": {
      const { teamId } = action;
      const already = state.selectedTeamIds.includes(teamId);
      return {
        ...state,
        selectedTeamIds: already
          ? state.selectedTeamIds.filter((id) => id !== teamId)
          : [...state.selectedTeamIds, teamId],
      };
    }
    case "KEEP_TEAMS": {
      const selectedTeamIds = state.selectedTeamIds.filter((id) => action.teamIds.includes(id));
      if (selectedTeamIds.length === state.selectedTeamIds.length) return state;
      return { ...state, selectedTeamIds };
    }
    case "SET_AUTOGEN_THEME": {
      return { ...state, autogenTheme: action.theme };
    }
    case "SET_AUTOGEN_PARITY": {
      return { ...state, autogenParity: action.parity };
    }
    case "REROLL_AUTOGEN_SEED": {
      return { ...state, autogenSeed: generateSeed() };
    }
    case "AUTOFILL_TEAM_SLOTS": {
      return state;
    }
    case "SET_MASTER_SEED": {
      return { ...state, masterSeed: action.seed };
    }
    case "REROLL_MASTER_SEED": {
      return { ...state, masterSeed: generateSeed() };
    }
    case "GO_TO_STEP": {
      return { ...state, step: action.step };
    }
    case "NEXT_STEP": {
      return { ...state, step: stepBeside(state, 1) };
    }
    case "PREV_STEP": {
      return { ...state, step: stepBeside(state, -1) };
    }
    case "SET_MANAGED_TEAM": {
      return { ...state, managedTeam: action.managedTeam };
    }
    case "SET_SEASON_NAME": {
      return { ...state, seasonName: action.name };
    }
    case "SWAP_TEAMS": {
      const [a, b] = action.places;
      const order = divisionOrderOf(state).map((place) =>
        place === a ? b : place === b ? a : place,
      );
      return { ...state, divisionSetup: { ...state.divisionSetup, order } };
    }
    case "REDRAW_DIVISIONS": {
      const order = drawDivisionOrder(seasonFormatOf(state).teams, generateSeed());
      return { ...state, divisionSetup: { ...state.divisionSetup, order } };
    }
    case "SET_DIVISION_NAME": {
      const names = { ...state.divisionSetup.names, [action.id]: action.name };
      return { ...state, divisionSetup: { ...state.divisionSetup, names } };
    }
    case "RESET": {
      return makeInitialState();
    }
    default: {
      return state;
    }
  }
}

const autogenVersionOf = (state: WizardState) => autogenVersionFor(seasonFormatOf(state).teams);

const generatesSameTeams = (a: WizardState, b: WizardState): boolean =>
  autogenVersionOf(a) === autogenVersionOf(b) &&
  a.masterSeed === b.masterSeed &&
  a.autogenSeed === b.autogenSeed &&
  a.autogenTheme === b.autogenTheme &&
  parityFromSlider(a.autogenParity) === parityFromSlider(b.autogenParity);

function hasManagedTeam(state: WizardState, before: WizardState): boolean {
  const { managedTeam, selectedTeamIds, teamMode } = state;
  switch (managedTeam?.kind) {
    case "own":
      return teamMode !== "allAutogen" && selectedTeamIds.includes(managedTeam.teamId);
    case "generated":
      return managedTeam.index < generatedTeamCount(state) && generatesSameTeams(state, before);
    default:
      return true;
  }
}

const hasSameTeams = (a: WizardState, b: WizardState): boolean =>
  ownTeamIds(a).join() === ownTeamIds(b).join() &&
  generatedTeamCount(a) === generatedTeamCount(b) &&
  (generatedTeamCount(a) === 0 || generatesSameTeams(a, b));

/**
 * The player chooses again when the managed team is no longer in the season. Divisions made for
 * other teams are dropped too, but their names stay.
 */
export function wizardReducer(state: WizardState, action: WizardAction): WizardState {
  const next = applyAction(state, action);
  const managedTeam = hasManagedTeam(next, state) ? next.managedTeam : null;
  const order = hasSameTeams(next, state) ? next.divisionSetup.order : null;
  if (managedTeam === next.managedTeam && order === next.divisionSetup.order) return next;
  return { ...next, managedTeam, divisionSetup: { ...next.divisionSetup, order } };
}

const SESSION_KEY = "league_wizard_v1";

export function loadWizardState(): WizardState | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as unknown;
    if (typeof parsed !== "object" || parsed === null) return null;
    if ((parsed as { _v?: unknown })._v !== 1) return null;
    // A setup begun in an older version may lack a field, or be at a step it no longer has.
    const state = {
      seasonName: "",
      managedTeam: null,
      playoffFormat: FINAL_FORMAT,
      divisionSetup: { order: null, names: {} },
      ...parsed,
    } as WizardState;
    return stepsOf(state).includes(state.step) ? state : { ...state, step: 5 };
  } catch {
    return null;
  }
}

export function saveWizardState(state: WizardState): void {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify(state));
  } catch {
    // sessionStorage may be unavailable (private browsing, quota exceeded)
  }
}

export function clearWizardState(): void {
  try {
    sessionStorage.removeItem(SESSION_KEY);
  } catch {
    // ignore
  }
}
