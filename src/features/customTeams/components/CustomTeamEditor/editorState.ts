import {
  isShirtNumber,
  makeAbbreviation,
  type MissingPlayers,
  missingPlayers,
  newcomersFrom,
  shirtNumbers,
  type TeamJersey,
  type TeamLogoChoice,
  wordAbbreviation,
} from "@blipit/league";
import type {
  CustomTeamDraft,
  GeneratedPlayer,
} from "@feat/customTeams/generation/generateDefaultTeam";
import {
  DEFAULT_BATTING_STAMINA,
  DEFAULT_PITCHING_STAMINA,
} from "@feat/customTeams/storage/customTeamSanitizers";
import { estimatedFielding } from "@shared/utils/fielding";

import type {
  CreateCustomTeamInput,
  PlayerLook,
  TeamBatterPlayer,
  TeamColors,
  TeamPitcherPlayer,
  TeamPlayer,
  TeamWithRoster,
} from "@storage/types";

import { DEFAULT_LINEUP_POSITIONS, positionName } from "./playerConstants";
import type { LookPart, PlayerTab } from "./playerParts";
import {
  HITTER_STAT_CAP,
  hitterStatTotal,
  isHitterOverCap,
  PITCHER_STAT_CAP,
  pitcherStatTotal,
} from "./statBudget";

/** A batter row as edited in the form. */
export interface EditorBatterPlayer {
  id: string;
  name: string;
  role: "batter";
  /** Position code (e.g. "C", "1B", "SS"). Empty string while unset. */
  position: string;
  handedness: "R" | "L" | "S";
  throwingHand?: "L" | "R";
  /** On their shirt, 0 to 99. Without one, saving keeps the number they had, or picks one. */
  jerseyNumber?: number;
  /** Saving gives a look to a player without one. */
  look?: PlayerLook;
  contact: number;
  power: number;
  speed: number;
  /** Batting stamina (0–100). Shown in the editor UI. Defaults to DEFAULT_BATTING_STAMINA when absent. */
  stamina?: number;
  /** Fielding (0–100). Absent while the player is on their estimated rating. */
  fielding?: number;
  /** The fielding they came with, which the stat cap allows. Absent when it is the estimate. */
  givenFielding?: number;
}

/** A pitcher row as edited in the form. */
export interface EditorPitcherPlayer {
  id: string;
  name: string;
  role: "pitcher";
  /** Position code (e.g. "SP", "RP"). Empty string while unset. */
  position: string;
  handedness: "R" | "L" | "S";
  /** On their shirt, 0 to 99. Without one, saving keeps the number they had, or picks one. */
  jerseyNumber?: number;
  /** Saving gives a look to a player without one. */
  look?: PlayerLook;
  velocity: number;
  control: number;
  movement: number;
  pitchingRole?: "SP" | "RP" | "SP/RP";
  /** Pitching stamina (0–100). Shown in the editor UI. Defaults to DEFAULT_PITCHING_STAMINA when absent. */
  stamina?: number;
  /** Fielding (0–100). Absent while the player is on their estimated rating. */
  fielding?: number;
}

export type EditorPlayer = EditorBatterPlayer | EditorPitcherPlayer;

/**
 * Patch shape for UPDATE_PLAYER actions and `onChange` callbacks.
 * A partial of either variant — callers patch only the fields relevant to
 * the player's role.
 */
export type EditorPlayerPatch = Partial<EditorBatterPlayer> | Partial<EditorPitcherPlayer>;

/** A hitter's stats as the cap sees them, with the estimated glove filled in. */
export const hitterBudgetOf = (player: EditorBatterPlayer) => {
  const { contact, power, speed } = player;
  const given = player.givenFielding ?? estimatedFielding(player.id);
  const stats = { contact, power, speed, fielding: player.fielding ?? given };
  return { stats, given, overCap: isHitterOverCap(stats, given) };
};

export interface EditorState {
  name: string;
  /** 2–3 char compact team label. Empty string while unset. */
  abbreviation: string;
  city: string;
  nickname: string;
  /** Undefined until the user picks colors; the team then wears its automatic ones. */
  colors?: TeamColors;
  /** Undefined while the name decides the logo. */
  mascot?: string;
  /** Set once the user picked a mascot, or the one from the name. */
  isMascotChosen?: boolean;
  /** False when the players wear plain caps and sleeves in 3D. */
  logoOnUniforms: boolean;
  /** Undefined while the jerseys are automatic. */
  jersey?: TeamJersey;
  lineup: EditorBatterPlayer[];
  bench: EditorBatterPlayer[];
  pitchers: EditorPitcherPlayer[];
  /** Set once any player was added. An imported one is in the database before the user saves. */
  playerAdded?: boolean;
  /** What the user typed themselves. A generated team never replaces it. */
  typed?: Partial<Record<TeamField, true>>;
  /** Rosters that generated players replaced, the latest one last, so that they can be put back. */
  replacedRosters?: Pick<EditorState, "lineup" | "bench" | "pitchers">[];
  /** The parts of a look that were picked by hand, by player id. New looks for many leave them out. */
  handPicked?: Readonly<Record<string, readonly LookPart[]>>;
  /** Set while the roster is a random one that nobody has touched: no loss when it goes. */
  isRandomRoster?: boolean;
  /** What went wrong while saving or importing. What still has to be fixed is worked out live. */
  error: string;
}

export type RosterSection = "lineup" | "bench" | "pitchers";

export type TeamField = "name" | "abbreviation" | "city" | "nickname";

export type EditorAction =
  | { type: "SET_FIELD"; field: TeamField; value: string }
  | {
      type: "UPDATE_PLAYER";
      section: RosterSection;
      index: number;
      player: EditorPlayerPatch;
      /** The part of their look that was picked by hand. */
      picked?: LookPart;
    }
  | {
      type: "ADD_PLAYER";
      section: RosterSection;
      player: EditorPlayer;
      /** The number an import has already saved for them, in case a teammate wears their own. */
      savedNumber?: number;
    }
  | { type: "REMOVE_PLAYER"; section: RosterSection; index: number }
  | { type: "MOVE_UP"; section: RosterSection; index: number }
  | { type: "MOVE_DOWN"; section: RosterSection; index: number }
  /** Reorder section by new ordered list of player IDs (used by DnD drag-end). */
  | { type: "REORDER"; section: RosterSection; orderedIds: string[] }
  /** Move a player from one section (lineup/bench) to the other at a given index. */
  | {
      type: "TRANSFER_PLAYER";
      fromSection: "lineup" | "bench";
      toSection: "lineup" | "bench";
      playerId: string;
      toIndex: number;
    }
  | { type: "APPLY_DRAFT"; draft: CustomTeamDraft }
  /** Adds players from the draft for whatever the roster still lacks. Nobody is replaced. */
  | {
      type: "FILL_ROSTER";
      draft: CustomTeamDraft;
      /** What players without a number of their own wear, which nobody new gets. */
      savedNumbers?: ReadonlyMap<string, number>;
    }
  | { type: "UNDO_DRAFT" }
  /** New looks for several players, by their ids. */
  | {
      type: "SET_LOOKS";
      looks: Readonly<Record<string, PlayerLook>>;
      /** What it is called when it is taken back. */
      what: string;
      /** Somebody whose look is no longer one that was picked by hand. */
      unpicked?: string;
    }
  /** Everything about the team as it first was. */
  | { type: "RESTORE_TEAM"; state: EditorState }
  | { type: "RESET"; state: EditorState }
  | { type: "SET_COLORS"; colors: TeamColors }
  | { type: "SET_MASCOT"; mascot: string | undefined }
  | { type: "SET_LOGO_ON_UNIFORMS"; shown: boolean }
  | { type: "SET_JERSEY"; jersey: TeamJersey | undefined }
  | { type: "SET_ERROR"; error: string };

/** Generated pitchers are stored with the generic position "P", so their role says which they are. */
const pitcherPosition = (position: string, role: EditorPitcherPlayer["pitchingRole"]): string =>
  position === "P" ? (role === "RP" ? "RP" : "SP") : position;

const moveItem = <T>(arr: T[], from: number, to: number): T[] => {
  if (to < 0 || to >= arr.length) return arr;
  const next = [...arr];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
};

/** The short name follows the city and name until the user types their own. */
const withSuggestedAbbreviation = (state: EditorState): EditorState => {
  if (state.typed?.abbreviation) return state;
  const name = state.name.trim();
  const letters = (text: string) => text.normalize("NFD").replace(/[^a-z0-9 ]/gi, "");
  const [cityLetters, nameLetters] = [letters(state.city).trim(), letters(name).trim()];
  // Names in other alphabets have no letters that fit, so the user types a short name.
  const abbreviation = !name
    ? ""
    : cityLetters && nameLetters
      ? makeAbbreviation(cityLetters, nameLetters)
      : wordAbbreviation(nameLetters || cityLetters);
  return { ...state, abbreviation };
};

const setField = (state: EditorState, field: TeamField, value: string): EditorState => {
  const { [field]: _, ...others } = state.typed ?? {};
  const typed = value.trim() ? { ...others, [field]: true as const } : others;
  const next = { ...state, [field]: value, typed, error: "" };
  return field === "abbreviation" ? next : withSuggestedAbbreviation(next);
};

export const openPositions = (lineup: readonly EditorBatterPlayer[]) =>
  DEFAULT_LINEUP_POSITIONS.filter(
    (position) => !lineup.some((player) => player.position === position),
  );

/** Hitters who have no position yet take the open ones, in the order of the lineup. */
const withPositions = (lineup: EditorBatterPlayer[]): EditorBatterPlayer[] => {
  const open = openPositions(lineup);
  return lineup.map((player) =>
    player.position ? player : { ...player, position: open.shift() ?? "" },
  );
};

type Roster = Pick<EditorState, "lineup" | "bench" | "pitchers">;

/** Who a team still needs before it is as complete as a generated one, with 26 players. */
export const openSpots = ({ lineup, bench, pitchers }: Roster): MissingPlayers =>
  missingPlayers({ lineup: withPositions(lineup), bench, pitchers });

const rosterOf = ({ lineup, bench, pitchers }: Roster) => ({ lineup, bench, pitchers });

const everyoneOn = ({ lineup, bench, pitchers }: Roster): EditorPlayer[] => [
  ...lineup,
  ...bench,
  ...pitchers,
];

/** Free numbers for the newcomers, by player id. */
export const numbersForNew = (
  team: Roster,
  newcomers: readonly { id: string }[],
  savedNumbers?: ReadonlyMap<string, number>,
): ReadonlyMap<string, number> => {
  const wearers = everyoneOn(team).map(({ id, jerseyNumber }) => ({
    id,
    jerseyNumber: jerseyNumber ?? savedNumbers?.get(id),
  }));
  return shirtNumbers("", [...wearers, ...newcomers.map(({ id }) => ({ id }))]);
};

const fillRoster = (
  state: EditorState,
  draft: CustomTeamDraft,
  savedNumbers?: ReadonlyMap<string, number>,
): EditorState => {
  const lineup = withPositions(state.lineup);
  const newcomers = newcomersFrom(draft, state, openSpots(state));
  const picked = {
    lineup: newcomers.lineup.map(draftBatterToEditor),
    bench: newcomers.bench.map(draftBatterToEditor),
    pitchers: newcomers.pitchers.map(draftPitcherToEditor),
  };
  const numbers = numbersForNew(state, everyoneOn(picked), savedNumbers);
  const numbered = <T extends EditorPlayer>(player: T): T => ({
    ...player,
    jerseyNumber: numbers.get(player.id),
  });
  const added = {
    lineup: picked.lineup.map(numbered),
    bench: picked.bench.map(numbered),
    pitchers: picked.pitchers.map(numbered),
  };
  return {
    ...state,
    replacedRosters: [...(state.replacedRosters ?? []), rosterOf(state)],
    lineup: [...lineup, ...added.lineup],
    bench: [...state.bench, ...added.bench],
    pitchers: [...state.pitchers, ...added.pitchers],
    playerAdded: true,
    error: "",
  };
};

export function editorReducer(state: EditorState, action: EditorAction): EditorState {
  const reduced = reduceEditor(state, action);
  const touched =
    action.type !== "APPLY_DRAFT" &&
    reduced.isRandomRoster &&
    (["lineup", "bench", "pitchers"] as const).some((list) => reduced[list] !== state[list]);
  return touched ? { ...reduced, isRandomRoster: undefined } : reduced;
}

function reduceEditor(state: EditorState, action: EditorAction): EditorState {
  switch (action.type) {
    case "SET_FIELD":
      return setField(state, action.field, action.value);
    case "FILL_ROSTER":
      return fillRoster(state, action.draft, action.savedNumbers);
    case "RESET":
    case "RESTORE_TEAM":
      return action.state;
    case "SET_LOOKS": {
      const dressed = <T extends EditorPlayer>(player: T): T =>
        action.looks[player.id] ? { ...player, look: action.looks[player.id] } : player;
      return {
        ...state,
        lineup: state.lineup.map(dressed),
        bench: state.bench.map(dressed),
        pitchers: state.pitchers.map(dressed),
        ...(action.unpicked && {
          handPicked: { ...state.handPicked, [action.unpicked]: [] },
        }),
        error: "",
      };
    }
    case "UNDO_DRAFT": {
      const earlier = [...(state.replacedRosters ?? [])];
      const last = earlier.pop();
      if (!last) return state;
      // The one on screen goes to the back of the line, so that work done since isn't lost either.
      const replacedRosters = state.isRandomRoster ? earlier : [rosterOf(state), ...earlier];
      return { ...state, ...last, replacedRosters, error: "" };
    }
    case "UPDATE_PLAYER": {
      // Use EditorPlayer[] cast so the spread works uniformly across all sections.
      const list = [...(state[action.section] as EditorPlayer[])];
      const current = list[action.index];
      const updated = { ...current, ...action.player } as EditorPlayer;
      // The role decides who can start or relieve, so it follows a newly chosen position.
      if (
        updated.role === "pitcher" &&
        updated.position !== current.position &&
        (updated.position === "SP" || updated.position === "RP")
      ) {
        updated.pitchingRole = updated.position;
      }
      list[action.index] = updated;
      return {
        ...state,
        [action.section]: list,
        ...(action.picked && {
          handPicked: {
            ...state.handPicked,
            [current.id]: [...new Set([...(state.handPicked?.[current.id] ?? []), action.picked])],
          },
        }),
        error: "",
      };
    }
    case "ADD_PLAYER": {
      const { section, player, savedNumber } = action;
      // By what the form shows now, which may not be saved yet. Without a number, saving picks one.
      const jerseyNumber = [player.jerseyNumber, savedNumber].find(
        (number) => !numberSharedWith(state, { ...player, jerseyNumber: number }),
      );
      return {
        ...state,
        [section]: [...state[section], { ...player, jerseyNumber }],
        playerAdded: true,
        error: "",
      };
    }
    case "REMOVE_PLAYER": {
      const list = (state[action.section] as EditorPlayer[]).filter((_, i) => i !== action.index);
      return { ...state, [action.section]: list, error: "" };
    }
    case "REORDER": {
      const lookup = new Map((state[action.section] as EditorPlayer[]).map((p) => [p.id, p]));
      const reordered = action.orderedIds.flatMap((id) => {
        const p = lookup.get(id);
        return p ? [p] : [];
      });
      return { ...state, [action.section]: reordered };
    }
    case "TRANSFER_PLAYER": {
      const player = state[action.fromSection].find((p) => p.id === action.playerId);
      if (!player) return state;
      const fromList = state[action.fromSection].filter((p) => p.id !== action.playerId);
      const toList = [...state[action.toSection]];
      // Nobody can join a full lineup, so whoever they are dropped on makes room.
      const starter = toList[action.toIndex];
      const isFull =
        action.toSection === "lineup" && toList.length >= DEFAULT_LINEUP_POSITIONS.length;
      if (isFull && starter) {
        toList[action.toIndex] = { ...player, position: starter.position };
        const bench = state.bench.map((p) => (p.id === player.id ? starter : p));
        return { ...state, lineup: toList, bench, error: "" };
      }
      // Nor can a full lineup spare one, so a starter dropped on somebody trades places too.
      const wasFull =
        action.fromSection === "lineup" && state.lineup.length === DEFAULT_LINEUP_POSITIONS.length;
      const substitute = state.bench[action.toIndex];
      if (wasFull && substitute) {
        const trade = <T extends EditorBatterPlayer>(p: T): T | EditorBatterPlayer =>
          p.id === player.id
            ? { ...substitute, position: player.position }
            : p.id === substitute.id
              ? player
              : p;
        return {
          ...state,
          lineup: state.lineup.map(trade),
          bench: state.bench.map(trade),
          error: "",
        };
      }
      const clampedIndex = Math.max(0, Math.min(action.toIndex, toList.length));
      toList.splice(clampedIndex, 0, player);
      return { ...state, [action.fromSection]: fromList, [action.toSection]: toList };
    }
    case "MOVE_UP":
      return {
        ...state,
        [action.section]: moveItem(
          state[action.section] as EditorPlayer[],
          action.index,
          action.index - 1,
        ),
      };
    case "MOVE_DOWN":
      return {
        ...state,
        [action.section]: moveItem(
          state[action.section] as EditorPlayer[],
          action.index,
          action.index + 1,
        ),
      };
    case "APPLY_DRAFT": {
      const { lineup, bench = [], pitchers } = action.draft.roster;
      const numbers = shirtNumbers(action.draft.name, [...lineup, ...bench, ...pitchers]);
      const numbered = <T extends EditorPlayer>(player: T): T => ({
        ...player,
        jerseyNumber: numbers.get(player.id),
      });
      const { typed = {} } = state;
      const hadPlayers = state.lineup.length + state.bench.length + state.pitchers.length > 0;
      const named: EditorState = {
        ...state,
        name: typed.name ? state.name : action.draft.name,
        abbreviation: typed.abbreviation ? state.abbreviation : (action.draft.abbreviation ?? ""),
        city: typed.city ? state.city : action.draft.city,
        nickname: typed.name ? state.nickname : action.draft.nickname,
      };
      return {
        // The draft's own short name only fits the draft's own names.
        ...(typed.name || typed.city ? withSuggestedAbbreviation(named) : named),
        // A random team that nobody touched is no loss, so it isn't kept.
        replacedRosters:
          hadPlayers && !state.isRandomRoster
            ? [...(state.replacedRosters ?? []), rosterOf(state)]
            : state.replacedRosters,
        isRandomRoster: true,
        lineup: lineup.map(draftBatterToEditor).map(numbered),
        bench: bench.map(draftBatterToEditor).map(numbered),
        pitchers: pitchers.map(draftPitcherToEditor).map(numbered),
        error: "",
      };
    }
    case "SET_COLORS":
      return { ...state, colors: action.colors, error: "" };
    case "SET_MASCOT":
      return { ...state, mascot: action.mascot, isMascotChosen: true, error: "" };
    case "SET_LOGO_ON_UNIFORMS":
      return { ...state, logoOnUniforms: action.shown, error: "" };
    case "SET_JERSEY":
      return { ...state, jersey: action.jersey, error: "" };
    case "SET_ERROR":
      return { ...state, error: action.error };
    default:
      return state;
  }
}

/** A saved number that nobody can wear counts as none. */
const savedNumber = ({ jerseyNumber }: TeamPlayer): { jerseyNumber?: number } =>
  isShirtNumber(jerseyNumber) ? { jerseyNumber } : {};

const draftBatterToEditor = (p: GeneratedPlayer): EditorBatterPlayer => ({
  id: p.id,
  name: p.name,
  role: "batter",
  position: p.position ?? "",
  handedness: p.handedness ?? "R",
  contact: p.batting.contact,
  power: p.batting.power,
  speed: p.batting.speed,
  stamina: p.batting.stamina ?? DEFAULT_BATTING_STAMINA,
});

const draftPitcherToEditor = (p: GeneratedPlayer): EditorPitcherPlayer => {
  const pitching = p.pitching ?? {
    velocity: 60,
    control: 60,
    movement: 60,
    stamina: DEFAULT_PITCHING_STAMINA,
  };
  return {
    id: p.id,
    name: p.name,
    role: "pitcher",
    position: pitcherPosition(p.position ?? "", p.pitchingRole),
    handedness: p.handedness ?? "R",
    velocity: pitching.velocity,
    control: pitching.control,
    movement: pitching.movement,
    stamina: pitching.stamina ?? DEFAULT_PITCHING_STAMINA,
    ...(p.pitchingRole !== undefined && { pitchingRole: p.pitchingRole }),
  };
};

const docBatterToEditor = (p: TeamBatterPlayer): EditorBatterPlayer => ({
  id: p.id,
  name: p.name,
  role: "batter",
  position: p.position ?? "",
  handedness: p.handedness ?? "R",
  ...(p.throwingHand !== undefined && { throwingHand: p.throwingHand }),
  ...savedNumber(p),
  ...(p.look && { look: p.look }),
  contact: p.batting.contact,
  power: p.batting.power,
  speed: p.batting.speed,
  stamina: p.batting.stamina ?? DEFAULT_BATTING_STAMINA,
  ...(p.batting.fielding !== undefined && {
    fielding: p.batting.fielding,
    givenFielding: p.batting.fielding,
  }),
});

const docPitcherToEditor = (p: TeamPitcherPlayer): EditorPitcherPlayer => {
  const pitching = p.pitching ?? {
    velocity: 60,
    control: 60,
    movement: 60,
    stamina: DEFAULT_PITCHING_STAMINA,
  };
  return {
    id: p.id,
    name: p.name,
    role: "pitcher",
    position: pitcherPosition(p.position ?? "", p.pitchingRole),
    handedness: p.handedness ?? "R",
    ...savedNumber(p),
    ...(p.look && { look: p.look }),
    velocity: pitching.velocity,
    control: pitching.control,
    movement: pitching.movement,
    stamina: pitching.stamina ?? DEFAULT_PITCHING_STAMINA,
    ...(p.pitching?.fielding !== undefined && { fielding: p.pitching.fielding }),
    ...(p.pitchingRole !== undefined && { pitchingRole: p.pitchingRole }),
  };
};

const docPlayerToEditor = (p: TeamPlayer): EditorPlayer =>
  p.role === "pitcher" ? docPitcherToEditor(p) : docBatterToEditor(p);

export const initEditorState = (team?: TeamWithRoster): EditorState => ({
  name: team?.name ?? "",
  abbreviation: team?.abbreviation ?? "",
  city: team?.city ?? "",
  nickname: team?.nickname ?? "",
  colors: team?.colors,
  mascot: team?.logo?.mascot,
  logoOnUniforms: !team?.logo?.hiddenOnUniforms,
  jersey: team?.jersey,
  lineup: (team?.roster.lineup ?? []).map(docPlayerToEditor) as EditorBatterPlayer[],
  bench: (team?.roster.bench ?? []).map(docPlayerToEditor) as EditorBatterPlayer[],
  pitchers: (team?.roster.pitchers ?? []).map(docPlayerToEditor) as EditorPitcherPlayer[],
  // A saved short name stays when the team is renamed.
  ...(team?.abbreviation && { typed: { abbreviation: true as const } }),
  error: "",
});

/** The teammate who already wears this player's number, if there is one. */
export const numberSharedWith = (
  { lineup, bench, pitchers }: Pick<EditorState, "lineup" | "bench" | "pitchers">,
  { id, jerseyNumber }: EditorPlayer,
): EditorPlayer | undefined =>
  jerseyNumber === undefined
    ? undefined
    : [...lineup, ...bench, ...pitchers].find(
        (other) => other.id !== id && other.jerseyNumber === jerseyNumber,
      );

/** The first problem that stops the team from being saved, or an empty string. */
export const validateEditorState = (state: EditorState): string =>
  listEditorProblems(state)[0]?.text ?? "";

const isUnnamed = ({ name }: EditorPlayer) => !name.trim();

/** Something to fix before the team can be saved, and where. */
export interface EditorProblem {
  text: string;
  part: "name" | "players";
  /** The id of the field to go to, when it is about one. */
  field?: "ct-name" | "ct-abbrev";
  /** The one to open, when it is about somebody. */
  playerId?: string;
  /** Where on their page, when it isn't their info. */
  tab?: PlayerTab;
  /** The list to go to, when it is about one other than the lineup. */
  list?: RosterSection;
}

/** What is wrong with the team's own names. */
export function listTeamInfoProblems(state: EditorState): EditorProblem[] {
  const problems: EditorProblem[] = [];
  if (!state.name.trim())
    problems.push({ text: "Team name is required.", part: "name", field: "ct-name" });
  const abbrev = state.abbreviation.trim();
  if (abbrev.length < 2 || abbrev.length > 3)
    problems.push({
      text: abbrev
        ? "Short name must be 2–3 characters."
        : "Short name is required (2–3 characters).",
      part: "name",
      field: "ct-abbrev",
    });
  return problems;
}

/** Which one a player without a name is, like "batter 3 (Shortstop)". */
const placeOf = ({ lineup, bench, pitchers }: EditorState, { id, position }: EditorPlayer) => {
  const at = (list: readonly EditorPlayer[]) => list.findIndex((player) => player.id === id) + 1;
  const place = at(lineup)
    ? `batter ${at(lineup)}`
    : at(bench)
      ? `bench player ${at(bench)}`
      : `pitcher ${at(pitchers)}`;
  return position ? `${place} (${positionName(position)})` : place;
};

const positionNames = (positions: readonly string[]): string =>
  positions.map(positionName).join(", ");

/** Everything that stops the team from being saved, in the order of the form. */
export function listEditorProblems(state: EditorState): EditorProblem[] {
  const { lineup, bench, pitchers } = state;
  const everyone = everyoneOn(state);
  const problems = listTeamInfoProblems(state);
  const add = (text: string, player?: EditorPlayer, tab?: PlayerTab) =>
    problems.push({
      text,
      part: "players",
      ...(player && { playerId: player.id }),
      ...(tab && { tab }),
    });

  if (lineup.length === 0)
    add("The lineup is empty. It needs nine hitters, one for each position.");

  const unnamed = everyone.filter(isUnnamed);
  if (unnamed.length > 0)
    add(
      `All players must have a name. ${unnamed.length === 1 ? "Still without one" : `${unnamed.length} still need one, first`}: ${placeOf(state, unnamed[0])}.`,
      unnamed[0],
    );

  // Names are unique within the team, whatever the case and wherever they play.
  const named = everyone.filter((player) => !isUnnamed(player));
  const sameName = (a: EditorPlayer, b: EditorPlayer) =>
    a.name.trim().toLowerCase() === b.name.trim().toLowerCase();
  const seconds = named.filter(
    (player, i) => named.findIndex((other) => sameName(other, player)) < i,
  );
  if (seconds.length > 0) {
    const firsts = new Set(seconds.map((p) => named.find((other) => sameName(other, p))!));
    const names = [...firsts].map(({ name }) => `"${name.trim()}"`).join(", ");
    add(`Duplicate player name: ${names}. Each player must have a unique name.`, seconds[0]);
  }

  const sharedNumbers = new Set<number | undefined>();
  for (const player of named) {
    const other = numberSharedWith(state, player);
    if (other && !sharedNumbers.has(player.jerseyNumber)) {
      sharedNumbers.add(player.jerseyNumber);
      add(
        `${player.name.trim()} and ${other.name.trim()} both wear number ${player.jerseyNumber}. Give one of them another number.`,
        player,
      );
    }
  }

  for (const position of DEFAULT_LINEUP_POSITIONS) {
    const there = lineup.filter((player) => player.position === position);
    if (there.length < 2) continue;
    const names = there.map(({ name }) => name.trim() || "a new player").join(" and ");
    add(`${positionNames([position])} is taken twice: ${names}.`, there[there.length - 1]);
  }
  const missing = openPositions(lineup);
  if (lineup.length > 0 && missing.length > 0) {
    // Whoever has no position yet is there to fill it.
    add(
      `Nobody in the lineup plays ${positionNames(missing)}.`,
      lineup.find(({ position }) => !position),
    );
  }

  if (lineup.length > DEFAULT_LINEUP_POSITIONS.length)
    add(
      `The lineup has ${lineup.length} players, and only ${DEFAULT_LINEUP_POSITIONS.length} can bat. Move the others to the bench.`,
    );

  if (pitchers.length === 0)
    problems.push({
      text: "You need at least one pitcher.",
      part: "players",
      list: "pitchers",
    });

  // Hitters: contact + power + speed + half of fielding ≤ HITTER_STAT_CAP.
  for (const player of [...lineup, ...bench]) {
    const { stats, overCap } = hitterBudgetOf(player);
    if (overCap)
      add(
        `${player.name || "A hitter"} is over the stat cap (${hitterStatTotal(stats)} / ${HITTER_STAT_CAP}).`,
        player,
        "ratings",
      );
  }

  for (const player of pitchers) {
    const { velocity, control, movement } = player;
    if (velocity === undefined || control === undefined || movement === undefined) {
      add(`${player.name || "A pitcher"} is missing pitching stats.`, player, "ratings");
      continue;
    }
    const total = pitcherStatTotal(velocity, control, movement);
    if (total > PITCHER_STAT_CAP)
      add(
        `${player.name || "A pitcher"} is over the stat cap (${total} / ${PITCHER_STAT_CAP}).`,
        player,
        "ratings",
      );
  }

  return problems;
}

/** What to save about the logo: undefined while nothing about it was changed. */
export const logoChoiceOf = ({
  mascot,
  logoOnUniforms,
}: Pick<EditorState, "mascot" | "logoOnUniforms">): TeamLogoChoice | undefined => {
  if (!mascot && logoOnUniforms) return undefined;
  return { ...(mascot && { mascot }), ...(!logoOnUniforms && { hiddenOnUniforms: true }) };
};

/** Maps EditorState to CreateCustomTeamInput. */
export function editorStateToCreateInput(state: EditorState): CreateCustomTeamInput {
  const logo = logoChoiceOf(state);
  return {
    name: state.name.trim(),
    abbreviation: state.abbreviation.trim().toUpperCase(),
    city: state.city.trim() || undefined,
    nickname: state.nickname.trim() || undefined,
    ...(state.colors && { colors: state.colors }),
    ...(logo && { logo }),
    ...(state.jersey && { jersey: state.jersey }),
    roster: {
      lineup: state.lineup.map(editorToTeamPlayer),
      bench: state.bench.map(editorToTeamPlayer),
      pitchers: state.pitchers.map(editorToTeamPlayer),
    },
  };
}

const editorToTeamPlayer = (p: EditorPlayer): TeamPlayer => {
  const trimmedPosition = p.position.trim();

  if (p.role === "pitcher") {
    // `position` must be "SP" or "RP" (the only values in PITCHER_POSITION_OPTIONS).
    // `pitchingRole` is the eligibility field and may additionally be "SP/RP".
    const knownPosition = pitcherPosition(trimmedPosition, p.pitchingRole);
    const normalizedPosition = knownPosition === "RP" ? "RP" : "SP";
    // A reliever holding the starter role was moved before the role followed the position.
    // The reverse is left alone: generated relievers were stored as "P" and once saved as SP.
    const normalizedPitchingRole =
      normalizedPosition === "RP" && p.pitchingRole === "SP"
        ? "RP"
        : (p.pitchingRole ??
          (trimmedPosition === "SP" || trimmedPosition === "RP" ? trimmedPosition : "SP/RP"));

    if (p.velocity === undefined || p.control === undefined || p.movement === undefined) {
      throw new Error("Pitcher is missing pitching stats.");
    }

    return {
      id: p.id,
      name: p.name.trim(),
      role: "pitcher",
      position: normalizedPosition,
      handedness: p.handedness,
      jerseyNumber: p.jerseyNumber,
      ...(p.look && { look: p.look }),
      pitching: {
        velocity: p.velocity,
        control: p.control,
        movement: p.movement,
        stamina: p.stamina ?? DEFAULT_PITCHING_STAMINA,
        ...(p.fielding !== undefined && { fielding: p.fielding }),
      },
      pitchingRole: normalizedPitchingRole,
    };
  }

  return {
    id: p.id,
    name: p.name.trim(),
    role: "batter",
    position: trimmedPosition || "DH",
    handedness: p.handedness,
    ...(p.throwingHand !== undefined && { throwingHand: p.throwingHand }),
    jerseyNumber: p.jerseyNumber,
    ...(p.look && { look: p.look }),
    batting: {
      contact: p.contact,
      power: p.power,
      speed: p.speed,
      stamina: p.stamina ?? DEFAULT_BATTING_STAMINA,
      ...(p.fielding !== undefined && { fielding: p.fielding }),
    },
  };
};

/**
 * Converts a single `EditorPlayer` to a `TeamPlayer`.
 * Exported for use in the player-export flow (where we need the role to
 * correctly populate the pitching fields and compute the player sig).
 * The player's role is determined by `p.role`.
 */
export const editorPlayerToTeamPlayer = (p: EditorPlayer): TeamPlayer => editorToTeamPlayer(p);
