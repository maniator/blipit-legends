import type { BoothLine, BoothRequest, CommentaryStyle } from "@feat/broadcast/booth/types";
import { RATE } from "@feat/broadcast/director/Director";
import { boothRequests } from "@feat/broadcast/hooks/boothRequests";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import { significanceOf } from "@feat/broadcast/timeline/significance";
import type { Stage } from "@feat/broadcast/timeline/stage";
import { stageAfter } from "@feat/broadcast/timeline/stage";
import type { BoothBeat, Pacing } from "@feat/broadcast/timeline/types";
import { customTeamToPlayerOverrides } from "@feat/customTeams/adapters/customTeamAdapter";
import { generateDefaultCustomTeamDraft } from "@feat/customTeams/generation/generateDefaultTeam";
import type { PlayEvent, State } from "@feat/gameplay/context/index";

import type { TeamWithRoster } from "@storage/types";
import { makeState } from "@test/helpers/gameplay";

import type { BanterHistory } from "../writer/banter/history";
import { createCommentaryWriter } from "../writer/index";

/** Test-only: a matchup between two generated clubs with real names, and a stand-in director. */
export const makeNamedMatchup = (seed: number): State => {
  const drafts = [seed * 2 + 1, seed * 2 + 2].map((n) => generateDefaultCustomTeamDraft(n));
  const [away, home] = drafts;
  const pair = <T>(pick: (d: (typeof drafts)[number]) => T): [T, T] => [pick(away), pick(home)];
  return makeState({
    gameInstanceId: `game-${seed}`,
    teams: ["away", "home"],
    teamLabels: pair((d) => `${d.city} ${d.nickname}`),
    playerOverrides: pair((d) => customTeamToPlayerOverrides(d as unknown as TeamWithRoster)),
    lineupOrder: pair((d) => d.roster.lineup.map((p) => p.id)),
    lineupPositions: pair((d) => d.roster.lineup.map((p) => p.position ?? "DH")),
    rosterBench: pair((d) => d.roster.bench.map((p) => p.id)),
    rosterPitchers: pair((d) => d.roster.pitchers.map((p) => p.id)),
    handednessByTeam: pair((d) =>
      Object.fromEntries(
        [...d.roster.lineup, ...d.roster.bench, ...d.roster.pitchers].flatMap((p) =>
          p.handedness ? [[p.id, p.handedness]] : [],
        ),
      ),
    ),
  });
};

export interface SpokenBeat {
  beat: BoothBeat;
  event: PlayEvent;
  request: BoothRequest;
  lines: BoothLine[];
}

const TIME: Record<BoothBeat, number> = {
  welcome: 14,
  matchup: 9,
  between_pitches: 7,
  windup: 2.2,
  contact: 2.2,
  result: 6,
  aftermath: 7,
  substitution: 12,
  decision: 8,
  half_break: 16,
  stretch: 8,
  final: 25,
};

const isMove = ({ kind }: PlayEvent) => kind === "pitching_change" || kind === "pinch_hitter";

/** Beats the director raises for one play, in the order they air. */
export const beatsFor = (event: PlayEvent, newBatter: boolean): BoothBeat[] => {
  if (event.kind === "session") return ["welcome"];
  if (event.kind !== "pitch" && event.kind !== "steal") return ["result"];
  const beats: BoothBeat[] = [newBatter ? "matchup" : "between_pitches", "windup"];
  if (event.kind === "steal" || event.contact) beats.push("contact");
  beats.push("result");
  const reacts = event.runs === 0 || (event.kind === "pitch" && event.result === "homerun");
  if (reacts && significanceOf(event) >= 0.25) beats.push("aftermath");
  if (event.endsGame) beats.push("final");
  else if (event.endsHalf) {
    beats.push("half_break");
    if (event.inning === 7 && event.battingTeam === 0) beats.push("stretch");
  }
  return beats;
};

const DIRECTIONS = ["left", "left_center", "center", "right_center", "right"] as const;
const GROUND = ["3B", "SS", "P", "2B", "1B"] as const;
const AIR = ["LF", "CF", "CF", "CF", "RF"] as const;

const ballFor = (event: PlayEvent): BoothRequest["ball"] => {
  if (event.kind !== "pitch" || !event.contact) return undefined;
  const i = (event.seq * 7) % 5;
  const infield = /ground|pop|bunt/.test(event.contact);
  const fielder = event.result === "homerun" ? null : infield ? GROUND[i] : AIR[i];
  return { toward: DIRECTIONS[i], fielder };
};

export const narrate = (
  events: PlayEvent[],
  initial: State,
  options: {
    style?: CommentaryStyle;
    pace?: number;
    withBall?: boolean;
    history?: BanterHistory;
  } = {},
): SpokenBeat[] => {
  const { style = "television", pace = 1, withBall = true, history } = options;
  const writer = createCommentaryWriter(history);
  writer.reset(initial);
  const out: SpokenBeat[] = [];
  let lastBatter = "";
  events.forEach((event, index) => {
    const at = event.kind === "pitch" || event.kind === "steal" ? event.batterId : lastBatter;
    const beats = beatsFor(event, at !== lastBatter);
    if (index === 0) beats.unshift("welcome");
    lastBatter = event.kind === "pitch" && event.result ? "" : at;
    let revealed = false;
    for (const beat of beats) {
      if (beat === "result") revealed = true;
      const request: BoothRequest = {
        beat,
        event,
        presented: revealed ? event.after : event.before,
        available: (isMove(event) ? TIME.substitution : TIME[beat]) * pace,
        style,
        significance: significanceOf(event),
        ...(withBall ? { ball: ballFor(event) } : {}),
      };
      out.push({ beat, event, request, lines: writer.write(request) });
    }
  });
  return out;
};

/** What the booth says over the real pictures: the beats and the time the 3D view gives it. */
export const airGame = (
  events: PlayEvent[],
  initial: State,
  {
    style = "television",
    pacing = "realistic",
  }: { style?: CommentaryStyle; pacing?: Exclude<Pacing, "instant"> } = {},
): SpokenBeat[] => {
  const writer = createCommentaryWriter();
  writer.reset(initial);
  let stage: Stage | null = null;
  return events.flatMap((event) => {
    const script = buildPlayScript(event, { stage, pacing });
    stage = stageAfter(script);
    return boothRequests(script, { style, rate: RATE[pacing] }).map((request) => ({
      beat: request.beat,
      event,
      request,
      lines: writer.write(request),
    }));
  });
};

export const asScript = (beats: SpokenBeat[]): string =>
  beats
    .flatMap(({ beat, lines }) =>
      lines.map((l) => `${l.speaker === "color" ? "JOSIE" : "WALT "} [${beat}] ${l.text}`),
    )
    .join("\n");

/** What a call sounds like when somebody has scored. */
export const RUN_WORDS =
  /\b(scores?|runs?|homer|shot|slam|gone|in comes?|brings? (in|home)|tied|ties|lead|in front|on the board|strikes? first|coming home)\b/i;
