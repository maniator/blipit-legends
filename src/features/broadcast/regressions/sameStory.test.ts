import type { DefensivePosition, GroundPoint } from "@blipit/scene3d/field/geometry";
import { DEFENSIVE_POSITIONS } from "@blipit/scene3d/field/geometry";
import { sampleBall, sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { ActorRole, ActorTrack } from "@blipit/scene3d/timeline/types";
import { buildPlayScript } from "@feat/broadcast/timeline/buildScript";
import type { Bag } from "@feat/broadcast/timeline/fielding";
import { bagSpot } from "@feat/broadcast/timeline/fielding";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { Stage } from "@feat/broadcast/timeline/stage";
import { stageAfter } from "@feat/broadcast/timeline/stage";
import type {
  PitchEvent,
  PlayEvent,
  RecordedPitch,
  RunnerMove,
  StealEvent,
} from "@feat/gameplay/context/playEvents";
import { beforeAll, describe, expect, it } from "vitest";

import { startNewEngineGame } from "@test/helpers/newEngine";
import { takeTurn } from "@test/helpers/takeTurn";

/*
 * The 3D picture used to make up its own version of a play: a ball hit to left was shown going to
 * right, a runner thrown out on a single kept standing there, and nobody ran on a wild pitch. Here
 * the picture of whole games is held against what the play-by-play said and what the engine
 * recorded.
 */

/** What the play-by-play of the games together has to have: some of it is rare. */
const RARE = [
  /bobbles it|drops it|can't handle it/,
  /throws it away/,
  /tagged out!/,
  /Wild pitch|Passed ball/,
  /double play/,
  /gets away! The batter is safe/,
];
const GAMES = { fewest: 3, most: 14 };

/** One picture and the words that the play-by-play had for that pitch. */
interface Told {
  name: string;
  event: PlayEvent;
  script: PlayScript;
  lines: string[];
}

const told: Told[] = [];
beforeAll(async () => {
  const said: string[] = [];
  // Twice, because a play with a steal in it is shown in parts, and some checks leave it out.
  const missing = () => RARE.filter((line) => said.filter((text) => line.test(text)).length < 2);
  let games = 0;
  for (let seed = 3; seed < 3 + GAMES.most; seed++) {
    const game = startNewEngineGame(seed);
    const turns: { events: PlayEvent[]; lines: string[] }[] = [];
    let [last, read] = [0, 0];
    game.playOut(() => {
      const events = game.events().filter(({ seq }) => seq > last);
      last = events.at(-1)?.seq ?? last;
      turns.push({ events, lines: game.log.slice(read) });
      read = game.log.length;
    });
    await takeTurn();
    const adds = missing().some((line) => game.log.some((text) => line.test(text)));
    if (games >= GAMES.fewest && !adds) {
      if (missing().length === 0) break;
      continue;
    }
    games += 1;
    said.push(...game.log);
    let stage: Stage | null = null;
    for (const { events, lines } of turns)
      for (const event of events) {
        const script = buildPlayScript(event, { stage, pacing: "realistic" });
        stage = stageAfter(script);
        const how = event.kind === "pitch" ? (event.result ?? event.outcome) : event.kind;
        told.push({ name: `game ${seed}, event ${event.seq}, ${how}`, event, script, lines });
      }
  }
}, 300_000);

const distance = (a: GroundPoint, b: GroundPoint): number => Math.hypot(a[0] - b[0], a[1] - b[1]);

const roleOf = ({ from }: RunnerMove): ActorRole =>
  from === "batter" ? "batter" : `runner_${(from + 1) as 1 | 2 | 3}`;

const trackOf = ({ script }: Told, role: ActorRole): ActorTrack =>
  script.actors.find((actor) => actor.role === role)!;

/** Metres that someone gets to a bag at the closest, from `since` on. */
const closestTo = (one: Told, role: ActorRole, bag: Bag, since = 0): number => {
  const track = trackOf(one, role);
  let best = Infinity;
  for (let t = Math.max(since, track.visible[0]); t <= one.script.duration; t += 0.04)
    best = Math.min(best, distance(sampleRoot(track, t).at, bagSpot(bag)));
  return best;
};

/** When the ball was hit, or got to the plate. */
const thrownAt = ({ script }: Told): number => script.thrownAt ?? 0;

const isLive = ({ event }: Told): boolean =>
  (event.kind === "steal" || (event.kind === "pitch" && event.outcome !== "foul")) &&
  event.recorded?.track != null;

const movesOf = ({ event }: Told): RunnerMove[] => ("moves" in event ? event.moves : []);

/** The half ended somewhere else before the hitter got to first. */
const wasCutShort = (one: Told, { from, playerId }: RunnerMove): boolean =>
  from === "batter" &&
  one.event.kind === "pitch" &&
  one.event.endsHalf &&
  isLive(one) &&
  !recordedOf(one).steps.some((step) => step.type === "touched" && step.runner === playerId);

/** The words of the play-by-play for who made an error. */
const POSITIONS: Record<string, DefensivePosition> = {
  ...{ pitcher: "P", catcher: "C", shortstop: "SS" },
  ...{ "first baseman": "1B", "second baseman": "2B", "third baseman": "3B" },
  ...{ "left fielder": "LF", "center fielder": "CF", "right fielder": "RF" },
};

/** Of "shortstop", and of "H SS", as these teams call theirs. */
const positionIn = (name: string): DefensivePosition =>
  POSITIONS[name] ?? DEFENSIVE_POSITIONS.find((position) => name.endsWith(` ${position}`))!;

/** How many runs a line of the play-by-play tells. */
const runsIn = (line: string): number => {
  const many = line.match(/(\d+) (?:more )?runs score/);
  if (many) return Number(many[1]);
  return /One run scores|Another run scores|Runner on second scores|Runner scores from first/.test(
    line,
  )
    ? 1
    : 0;
};

/** Outs that are not made on the bases. */
const AT_THE_PLATE = new Set(["strikeout", "caught", "infieldFly"]);

/** A steal is a picture of its own, right after that of the pitch it came on. */
const isShownLive = (one: Told): boolean => {
  const next = told[told.indexOf(one) + 1]?.event;
  return isLive(one) && !(next?.kind === "steal" && one.event.kind === "pitch");
};

/** Whose place in the field this is. */
const positionOf = (event: PlayEvent, id: string): DefensivePosition | undefined => {
  const side = 1 - event.battingTeam;
  if (event.kind === "pitch" && event.pitcherId === id) return "P";
  const spot = event.before.lineupPositions[side][event.before.lineupOrder[side].indexOf(id)];
  return DEFENSIVE_POSITIONS.find((position) => position === spot);
};

/** Those who had the ball after it was hit, in order, once for each time. */
const holders = (one: Told): string[] =>
  one.script.ball
    .flatMap((leg) => (leg.kind === "held" && leg.t0 > thrownAt(one) ? [leg.by] : []))
    .filter((by, i, all) => by !== all[i - 1]);

const recordedOf = ({ event }: Told): RecordedPitch => (event as PitchEvent | StealEvent).recorded!;

/** When something happened, in ticks of the engine. */
const tickOf = (step: RecordedPitch["steps"][number]): number =>
  step.type === "out" ? step.out.tick : "tick" in step ? step.tick : 0;

/** Metres between the ball in the picture and the engine's, allowing a blink between the two. */
const ballOff = ({ script }: Told, { t, at }: { t: number; at: readonly number[] }): number => {
  let best = Infinity;
  for (let late = -0.1; late <= 0.3; late += 0.02) {
    const ball = sampleBall(script, t + late);
    if (ball) best = Math.min(best, distance([ball[0], ball[2]], [at[0], at[1]]));
  }
  return best;
};

describe("the picture tells the same story as the play-by-play", () => {
  it("has a bit of everything in these games", () => {
    const text = told.flatMap(({ lines }) => lines).join("\n");
    for (const line of RARE) expect(text).toMatch(line);
    const hits = told.filter(({ event }) => event.kind === "pitch" && event.outcome === "in_play");
    expect(hits.length).toBeGreaterThan(120);
  });

  it("sends the ball where the engine sent it, from contact to the end of the play", () => {
    const wrong = told
      .filter((one) => isLive(one) && one.event.kind === "pitch" && one.event.outcome === "in_play")
      .flatMap((one) => {
        const { track, steps } = recordedOf(one);
        const { rows, from, every } = track!;
        const gone = steps.find(({ type }) => type === "ballOver");
        // After the last thing that happened, whoever has the ball may walk off with it.
        const lastly = Math.max(0, ...steps.map(tickOf));
        const until = gone?.type === "ballOver" ? gone.tick : lastly + 25;
        const off = rows.map((row, i) => {
          const tick = from + i * every;
          if (tick > until) return 0;
          const at = [row[row.length - 3] / 100, row[row.length - 1] / 100];
          return ballOff(one, { t: thrownAt(one) + tick / 50, at });
        });
        const most = Math.max(...off);
        return most > 4
          ? [`${one.name}: ${most.toFixed(1)} m off at ${off.indexOf(most) / 10} s`]
          : [];
      });
    expect(wrong).toEqual([]);
  });

  it("puts the ball in the hands of the same fielders, in the same order", () => {
    const wrong = told.filter(isShownLive).flatMap((one) => {
      const handled = recordedOf(one)
        .steps.flatMap((step) =>
          step.type === "fielded" ? [positionOf(one.event, step.by) as string] : [],
        )
        .filter((by, i, all) => by !== all[i - 1]);
      const had = holders(one);
      // A catcher who throws on a steal had the pitch before anything was recorded.
      const start = had[0] === "C" && handled[0] !== "C" ? 1 : 0;
      const shown = had.slice(start, start + handled.length);
      return shown.join() === handled.join()
        ? []
        : [`${one.name}: engine ${handled.join()}, picture ${holders(one).join()}`];
    });
    expect(wrong).toEqual([]);
  });

  it("shows everyone who moved up getting to the bag they are on afterwards", () => {
    const wrong = told.flatMap((one) => {
      return movesOf(one).flatMap((move) => {
        if (move.to === "out" || move.to === move.from || wasCutShort(one, move)) return [];
        const metres = closestTo(one, roleOf(move), move.to === "home" ? 3 : (move.to as Bag));
        return metres < 1.8
          ? []
          : [`${one.name}: ${roleOf(move)} ${metres.toFixed(1)} m from ${move.to}`];
      });
    });
    expect(wrong).toEqual([]);
  });

  it("puts out on the bases whoever the engine put out, where it happened, with an umpire's signal", () => {
    let count = 0;
    const wrong = told.filter(isShownLive).flatMap((one) =>
      recordedOf(one).steps.flatMap((step) => {
        if (step.type !== "out" || AT_THE_PLATE.has(step.out.how)) return [];
        count += 1;
        const { id, tick } = step.out;
        const move = movesOf(one).find(({ playerId }) => playerId === id)!;
        const { track } = recordedOf(one);
        const nth = Math.round((tick - track!.from) / track!.every);
        const row = track!.rows[Math.min(track!.rows.length - 1, nth)];
        const column = 2 * track!.who.indexOf(id);
        const spot: GroundPoint = [row[column] / 100, row[column + 1] / 100];
        const runner = trackOf(one, roleOf(move));
        // A steal goes at the picture's own pace, and is over when the umpire calls it.
        const t = one.event.kind === "steal" ? one.script.revealAt : thrownAt(one) + tick / 50;
        const metres = distance(sampleRoot(runner, t).at, spot);
        const called = one.script.actors.some(
          ({ role, segments }) =>
            role.startsWith("ump_") && segments.some(({ motion }) => motion === "umpire_out"),
        );
        return metres < 4.5 && called
          ? []
          : [`${one.name}: ${step.out.how}, ${metres.toFixed(1)} m off, called ${called}`];
      }),
    );
    expect(wrong).toEqual([]);
    expect(count).toBeGreaterThan(50);
  });

  it("shows the ball getting away from whoever the text gives the error to", () => {
    const errors = told.filter(isShownLive).flatMap((one) => {
      const name = one.lines.flatMap(
        (line) => line.match(/Error on (?:the )?([\w ]+)\./)?.[1] ?? [],
      )[0];
      return name ? [{ one, by: positionIn(name), thrown: one.lines.some((l) => /throws it away/.test(l)) }] : []; // prettier-ignore
    });
    expect(errors.some(({ thrown }) => thrown)).toBe(true);
    expect(errors.some(({ thrown }) => !thrown)).toBe(true);
    const wrong = errors.flatMap(({ one, by, thrown }) => {
      const { ball } = one.script;
      const got = ball.some((leg, i) => {
        const next = ball[i + 1];
        if (leg.t0 < thrownAt(one) || next?.kind !== "flight") return false;
        // It leaves the hand, and nobody has it when it comes down.
        if (thrown) return leg.kind === "held" && leg.by === by && ball[i + 2]?.kind !== "held";
        if (leg.kind !== "flight") return false;
        const { at } = sampleRoot(trackOf(one, by), leg.t1);
        return distance(at, [leg.to[0], leg.to[2]]) < 3;
      });
      return got ? [] : [`${one.name}: nothing gets away from the ${by}`];
    });
    expect(wrong).toEqual([]);
  });

  it("tells the announcers about long chases and great plays, as in games without a recording", () => {
    const live = told.filter((one) => isLive(one) && one.script.hit);
    expect(live.some(({ script }) => script.hit!.chased)).toBe(true);
    const great = live.filter(({ script }) => script.hit!.great);
    expect(great.length).toBeGreaterThan(0);
    for (const { name, event } of great)
      expect("outs" in event && event.outs, name).toBeGreaterThan(0);
  });

  it("shows a wild pitch or a passed ball rolling away from the plate", () => {
    const away = told.filter(
      (one) =>
        isShownLive(one) &&
        one.lines.some((line) => /Wild pitch|Passed ball|the ball gets away/.test(line)),
    );
    expect(away.length).toBeGreaterThan(1);
    const wrong = away.flatMap((one) => {
      const loose = one.script.ball.some(
        (leg) =>
          leg.kind === "flight" &&
          leg.t0 > thrownAt(one) &&
          leg.to[1] < 0.1 &&
          Math.hypot(leg.to[0], leg.to[2]) > 3,
      );
      return loose ? [] : [one.name];
    });
    expect(wrong).toEqual([]);
  });

  it("brings home as many runners as the text says scored", () => {
    const turns = [...new Set(told.map(({ lines }) => lines))];
    let runs = 0;
    const wrong = turns.flatMap((lines) => {
      const said = lines.reduce((sum, line) => sum + runsIn(line), 0);
      runs += said;
      const pictures = told.filter((one) => one.lines === lines);
      const home = pictures.flatMap((one) =>
        movesOf(one).filter(
          (move) => move.to === "home" && closestTo(one, roleOf(move), 3, thrownAt(one) + 1) < 1.8,
        ),
      );
      return home.length === said ? [] : [`${pictures[0].name}: ${home.length} of ${said}`];
    });
    expect(wrong).toEqual([]);
    expect(runs).toBeGreaterThan(10);
  });
});
