import type { PlayEvent, State } from "@feat/gameplay/context/index";
import type { PitchEvent, StealEvent, SubstitutionEvent } from "@feat/gameplay/context/playEvents";
import { isSubstitution } from "@feat/gameplay/context/playEvents";

import {
  battingLine,
  battingStat,
  currentBatterId,
  currentPitcher,
  pitcherEntry,
  pitchingLine,
  playerName,
} from "../gameFacts";
import { pitchReading } from "../scorebugView";
import type { AtBatHistory } from "./atBatHistory";
import { lastResult } from "./atBatHistory";
import { dueUpGraphic, inningGraphic } from "./breakGraphics";
import type { CareerBook } from "./careerBook";
import { NO_CAREERS } from "./careerBook";
import type { BroadcastGraphic, GraphicPerson } from "./graphic";
import { homeRunTitle, OUTCOME_TEXT, PITCH_NAMES, RESULT_TEXT } from "./playText";

const BASE_NAMES = ["first", "second", "third"] as const;

const other = (team: 0 | 1): 0 | 1 => (team === 0 ? 1 : 0);

const runsText = (runs: number): string => `${runs} ${runs === 1 ? "run scores" : "runs score"}`;

const batterPerson = (state: State, team: 0 | 1, id: string): GraphicPerson => ({
  role: state.playerOverrides[team]?.[id]?.position ?? "Batting",
  name: playerName(state, team, id),
  line: battingLine(battingStat(state, team, id)),
});

const pitcherPerson = (state: State, team: 0 | 1, id: string | null): GraphicPerson => ({
  role: "Pitching",
  name: id ? playerName(state, team, id) : currentPitcher(state).name,
  line: pitchingLine(pitcherEntry(state, team, id)),
});

const scoringNames = (event: PitchEvent): string[] =>
  event.moves
    .filter((move) => move.to === "home" && move.from !== "batter" && move.playerId)
    .map((move) => playerName(event.after, event.battingTeam, move.playerId));

const pitchGraphic = (event: PitchEvent): BroadcastGraphic => ({
  id: `${event.seq}-pitch`,
  kind: "pitch",
  team: null,
  title: event.outcome === "in_play" ? "In play" : OUTCOME_TEXT[event.outcome],
  // A measured pitch is named in the score box, with its speed.
  detail: event.pitchType && !pitchReading(event) ? PITCH_NAMES[event.pitchType] : null,
  people: [],
  hold: 2.5,
  weight: 0,
});

const playGraphic = (event: PitchEvent): BroadcastGraphic => {
  const result = event.result!;
  const homer = result === "homerun";
  const names = scoringNames(event);
  const scored =
    names.length > 0 ? `${names.join(", ")} ${names.length > 1 ? "score" : "scores"}` : null;
  const detail = event.runs > 0 && !homer ? (scored ?? runsText(event.runs)) : null;
  const defense = other(event.battingTeam);
  const people = [batterPerson(event.after, event.battingTeam, event.batterId)];
  if (result === "strikeout") {
    people.unshift(pitcherPerson(event.after, defense, event.pitcherId));
  }
  return {
    id: `${event.seq}-play`,
    kind: homer ? "homerun" : "play",
    team: result === "strikeout" || result === "double_play" ? defense : event.battingTeam,
    title: homer ? homeRunTitle(event.runs) : RESULT_TEXT[result],
    detail,
    people,
    hold: homer ? 9 : event.runs > 0 ? 7 : 4.5,
    weight: event.runs > 0 ? 2 : 1,
  };
};

const stealGraphic = (event: StealEvent): BroadcastGraphic => {
  const runner = event.moves.find((move) => move.to !== move.from);
  const base = runner?.to === "out" ? runner.outAt : runner?.to;
  const where = typeof base === "number" && base !== 3 ? ` ${BASE_NAMES[base]}` : "";
  return {
    id: `${event.seq}-steal`,
    kind: "play",
    team: event.success ? event.battingTeam : other(event.battingTeam),
    title: event.success ? "Stolen base" : "Caught stealing",
    detail: `${playerName(event.before, event.battingTeam, runner?.playerId ?? null)} ${
      event.success ? "takes" : "is out at"
    }${where || " the base"}`,
    people: [],
    hold: 5,
    weight: 1,
  };
};

const ROSTER_TITLE: Record<SubstitutionEvent["kind"], string> = {
  pitching_change: "Pitching change",
  pinch_hitter: "Substitution",
  pinch_runner: "Pinch runner",
};

const rosterGraphic = (event: SubstitutionEvent, careers: CareerBook): BroadcastGraphic => {
  const pitching = event.kind === "pitching_change";
  const running = event.kind === "pinch_runner";
  const replaced = playerName(event.before, event.team, event.outId);
  const pitcher = pitcherPerson(event.after, event.team, event.inId);
  const incoming = pitching
    ? {
        ...pitcher,
        role: "Now pitching",
        line: pitcher.line ?? careers.pitchers[event.inId] ?? null,
      }
    : {
        ...batterPerson(event.after, event.team, event.inId),
        role: running ? "Now running" : "Now batting",
      };
  return {
    id: `${event.seq}-roster`,
    kind: "roster",
    team: event.team,
    title: ROSTER_TITLE[event.kind],
    detail: running ? `For ${replaced} at ${BASE_NAMES[event.base]}` : `Replaces ${replaced}`,
    people: [incoming],
    hold: 6,
    weight: 2,
  };
};

/** Shared by both ways to introduce a hitter, so one that is on air or done is not repeated. */
const introId = (batterId: string): string => `${batterId}-intro`;

const matchupGraphic = (
  state: State,
  { seq }: PlayEvent,
  history: AtBatHistory,
): BroadcastGraphic => {
  const batterId = currentBatterId(state);
  const batter = batterPerson(state, state.atBat, batterId);
  const last = lastResult(history, batterId, seq);
  return {
    id: introId(batterId),
    kind: "matchup",
    team: state.atBat,
    title: batter.name,
    detail: [batter.role, batter.line].filter(Boolean).join(" · "),
    people: last ? [{ role: "Last time up", name: last, line: null }] : [],
    hold: 6,
    weight: 0,
  };
};

/** Career numbers on a hitter's first trip to the plate; null when there are none worth showing. */
export const careerGraphic = (state: State, careers: CareerBook): BroadcastGraphic | null => {
  const batterId = currentBatterId(state);
  const team = state.atBat;
  const career = careers.batters[batterId];
  // Saves from before plate appearances were counted still have the at-bats themselves.
  const hasBatted =
    (state.batterPlateAppearances[team][batterId] ?? 0) > 0 ||
    battingLine(battingStat(state, team, batterId)) !== null;
  if (!career || hasBatted) return null;
  return {
    id: introId(batterId),
    kind: "career",
    team,
    title: playerName(state, team, batterId),
    detail: career,
    people: [],
    hold: 6,
    weight: 0,
  };
};

/** Graphics to show, in order, once the audience has seen this event's outcome. */
export const buildGraphics = (
  event: PlayEvent,
  history: AtBatHistory,
  careers: CareerBook = NO_CAREERS,
): BroadcastGraphic[] => {
  const graphics: BroadcastGraphic[] = [];
  const ended = (event.kind === "pitch" || event.kind === "steal") && event.endsHalf;

  if (event.kind === "pitch")
    graphics.push(event.result ? playGraphic(event) : pitchGraphic(event));
  if (event.kind === "steal") graphics.push(stealGraphic(event));
  if (isSubstitution(event)) graphics.push(rosterGraphic(event, careers));
  if (event.kind === "defensive_shift") {
    graphics.push({
      id: `${event.seq}-shift`,
      kind: "roster",
      team: event.team,
      title: event.on ? "Defensive shift on" : "Standard alignment",
      detail: null,
      people: [],
      hold: 3.5,
      weight: 0,
    });
  }
  // The final card carries the line score of a finished game.
  if (event.after.gameOver) return graphics;
  const career = careerGraphic(event.after, careers);
  if (ended) {
    graphics.push(inningGraphic(event), dueUpGraphic(event.after, event.seq));
    if (career) graphics.push(career);
    return graphics;
  }
  const pinchHitterUp =
    event.kind === "pinch_hitter" && event.inId === currentBatterId(event.after);
  const newBatter =
    event.kind === "session" ||
    event.kind === "pitching_change" ||
    (event.kind === "pitch" && event.result !== null);
  if (career && (newBatter || pinchHitterUp)) graphics.push(career);
  else if (newBatter) graphics.push(matchupGraphic(event.after, event, history));
  return graphics;
};
