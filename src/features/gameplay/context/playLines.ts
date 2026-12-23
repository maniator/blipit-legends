import { Hit } from "@shared/constants/hitTypes";
import { generateRoster } from "@shared/utils/roster";

import type { PlayLine, PlayLogEntry } from "./gameLogTypes";
import type { State } from "./gameStateTypes";
import type { PitchEvent, PlayEvent, StealEvent } from "./playEventTypes";

export type { PlayLine } from "./gameLogTypes";

type EventBody<T> = T extends unknown ? Omit<T, "seq"> : never;

const BASES = ["first", "second", "third", "home"] as const;

const RESULTS: Record<NonNullable<PitchEvent["result"]>, [tag: string, words: string]> = {
  single: ["1B", "singles"],
  double: ["2B", "doubles"],
  triple: ["3B", "triples"],
  homerun: ["HR", "hits a home run"],
  walk: ["BB", "walks"],
  strikeout: ["K", "strikes out"],
  ground_out: ["Out", "grounds out"],
  fly_out: ["Out", "flies out"],
  line_out: ["Out", "lines out"],
  pop_out: ["Out", "pops out"],
  bunt_out: ["Out", "bunts into an out"],
  double_play: ["DP", "hits into a double play"],
  fielders_choice: ["FC", "hits into a fielder's choice"],
  reached_on_error: ["E", "reaches on an error"],
  sacrifice_fly: ["SF", "hits a sacrifice fly"],
  sacrifice_bunt: ["SH", "lays down a sacrifice bunt"],
};

/** Results whose words already tell of an out on the bases. */
const SAYS_OUT = new Set<PitchEvent["result"]>(["double_play", "fielders_choice", "bunt_out"]);

const HITS: Record<Hit, [tag: string, words: string]> = {
  [Hit.Single]: RESULTS.single,
  [Hit.Double]: RESULTS.double,
  [Hit.Triple]: RESULTS.triple,
  [Hit.Homerun]: RESULTS.homerun,
  [Hit.Walk]: RESULTS.walk,
};

const nameOf = (state: State, team: 0 | 1, id: string | null): string => {
  const nickname = id && state.playerOverrides[team]?.[id]?.nickname?.trim();
  if (nickname) return nickname;
  const { batters, pitcher } = generateRoster(state.teams[team]);
  const generated = [...batters, pitcher].find((player) => player.id === id);
  if (generated) return generated.name;
  const slot = id ? state.lineupOrder[team].indexOf(id) : -1;
  return slot >= 0 ? `Batter ${slot + 1}` : "A player";
};

const listed = (names: string[]): string =>
  names.length < 2 ? names.join("") : `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`;

const describePitch = (play: EventBody<PitchEvent>): [tag: string, text: string] | null => {
  const { result, moves, before, battingTeam, batterId, runs, outcome, recorded } = play;
  const batter = nameOf(before, battingTeam, batterId);
  const outs = moves
    .filter((m) => m.to === "out" && m.from !== "batter" && m.playerId)
    .map((m) => nameOf(before, battingTeam, m.playerId));
  if (result === null) {
    // Nobody finished a turn at bat, but a pitch that got away can still bring in a run.
    if (runs === 0) return outs.length > 0 ? ["Out", `${listed(outs)} is out on the bases`] : null;
    const scored = moves.filter((m) => m.to === "home").map((m) => m.playerId);
    const names = listed(scored.map((id) => nameOf(before, battingTeam, id)));
    return ["Run", `${names} ${scored.length > 1 ? "score" : "scores"} with ${batter} at bat`];
  }
  if (recorded?.call === "hitBatter") return ["HBP", `${batter} is hit by a pitch`];
  if (outcome === "intentional_walk") return ["IBB", `${batter} is walked on purpose`];
  const [tag, words] = RESULTS[result];
  const isSafe = result === "strikeout" && moves.some((m) => m.from === "batter" && m.to !== "out");
  const safe = isSafe ? ", but the ball gets away and he is safe" : "";
  const also =
    outs.length > 0 && !SAYS_OUT.has(result) ? `, and ${listed(outs)} is out on the bases` : "";
  return [tag, `${batter} ${words}${safe}${also}`];
};

const describeSteal = ({
  moves,
  success,
  before,
  battingTeam,
}: EventBody<StealEvent>): [tag: string, text: string] | null => {
  const ran = moves.filter((move) => move.to !== move.from);
  const runner = success ? ran[0] : ran.find((move) => move.to === "out");
  if (!runner) return null;
  const name = nameOf(before, battingTeam, runner.playerId);
  // The next base is the one he stole. He may have gone on from there when the throw got away.
  const stolen = runner.from === "batter" ? 0 : ((runner.from + 1) as 1 | 2 | 3);
  if (success) return ["SB", `${name} steals ${BASES[stolen]}`];
  const at = runner.outAt ?? 1;
  return ["CS", `${name} is caught stealing ${BASES[at]}`];
};

const describe = (event: EventBody<PlayEvent>): [tag: string, text: string] | null => {
  switch (event.kind) {
    case "pitch":
      return describePitch(event);
    case "steal":
      return describeSteal(event);
    case "pitching_change":
    case "pinch_hitter":
    case "pinch_runner": {
      const name = (id: string) => nameOf(event.after, event.team, id);
      const does = {
        pitching_change: "comes in to pitch for",
        pinch_hitter: "takes the place of",
        pinch_runner: "runs for",
      }[event.kind];
      return ["Sub", `${name(event.inId)} ${does} ${name(event.outId)}`];
    }
    default:
      return null;
  }
};

const lineOf = (event: EventBody<PlayEvent>): PlayLine | null => {
  const said = describe(event);
  if (!said) return null;
  const { inning, battingTeam: half } = event;
  return { inning, half, tag: said[0], text: said[1], runs: "runs" in event ? event.runs : 0 };
};

const fromHit = ({ inning, half, batterNum, batterName, event, runs }: PlayLogEntry): PlayLine => {
  const [tag, words] = HITS[event];
  return { inning, half, tag, text: `${batterName ?? `Batter ${batterNum}`} ${words}`, runs };
};

/** Oldest first. A save from before there were lines only knows its hits and walks. */
export const playLinesOf = ({ plays, playLog }: Pick<State, "plays" | "playLog">): PlayLine[] =>
  plays ?? playLog.map(fromHit);

/**
 * Writes what happened into the game's play-by-play, so that a saved game still has it. The
 * states around each event get it too, because 3D shows those until the picture has caught up.
 *
 * @param events What followed from one another, oldest first. The last one leads to `game`.
 */
export const withPlayLines = <T extends EventBody<PlayEvent>>(
  game: State,
  events: T[],
): { game: State; events: T[] } => {
  const lines = events.map(lineOf);
  if (lines.every((line) => line === null)) return { game, events };
  let state = events[0].before;
  let plays = playLinesOf(state);
  const told = events.map((event, i) => {
    const line = lines[i];
    if (line) plays = [...plays, line];
    const before = state;
    state = { ...(i === events.length - 1 ? game : event.after), plays };
    return { ...event, before, after: state };
  });
  return { game: state, events: told };
};
