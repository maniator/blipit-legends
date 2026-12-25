import type { SeriesStakes } from "@blipit/league";
import { distance, dugoutSpot } from "@blipit/scene3d/field/geometry";
import { sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack, Pacing } from "@blipit/scene3d/timeline/types";
import type { PlayEvent } from "@feat/gameplay/context/index";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { playNewEngineGame } from "@test/helpers/newEngineBroadcast";

import { buildPlayScript } from "../timeline/buildScript";
import type { PlayScript } from "../timeline/playScript";
import type { Stage } from "../timeline/stage";
import { stageAfter } from "../timeline/stage";

vi.setConfig({ testTimeout: 120_000, hookTimeout: 240_000 });

/**
 * Asked for by the owner: "proper celebration by the players and announcers for a series win etc".
 * Whoever wins a playoff series mobs the mound, or the hitter who won it, and for the title the
 * party is bigger still.
 */
type Shown = Exclude<Pacing, "instant">;

/** Both sides need one more win, so whoever wins takes the series. */
const DECIDER: Record<"series" | "title", SeriesStakes> = {
  series: { bestOf: 3, wins: [1, 1], next: "final" },
  title: { bestOf: 7, wins: [3, 3], next: null },
};
/** Nobody can win it yet. */
const OPENER: SeriesStakes = { bestOf: 7, wins: [0, 0], next: null };

const within = <Event extends PlayEvent>(event: Event, series?: SeriesStakes): Event => ({
  ...event,
  before: { ...event.before, series },
  after: { ...event.after, series },
});

type Ending = { last: PlayEvent; stage: Stage | null };

const film = ({ last, stage }: Ending, series?: SeriesStakes, pacing: Shown = "realistic") =>
  buildPlayScript(within(last, series), { stage, pacing });

const winnerOf = ({ event }: PlayScript): 0 | 1 => {
  const [away, home] = event.after.score;
  return away > home ? 0 : 1;
};
const walksOff = ({ last }: Ending): boolean =>
  last.after.score[last.battingTeam] > last.after.score[1 - last.battingTeam];
const label = ({ event }: PlayScript): string => `${event.after.gameInstanceId} #${event.seq}`;

/** The winners who jump up and down at a moment, and where. */
const jumping = (script: PlayScript, t: number): ActorTrack[] =>
  script.actors.filter(
    (track) =>
      track.team === winnerOf(script) &&
      track.visible[0] <= t &&
      t < track.visible[1] &&
      track.segments.some((s) => s.motion === "hop" && s.t0 <= t && t < s.t1),
  );
const party = (script: PlayScript): number => script.duration - script.revealAt;

describe("winning a playoff series", () => {
  const inField: Ending[] = [];
  const atBat: Ending[] = [];

  beforeAll(async () => {
    for (let seed = 1; seed < 40 && (inField.length < 4 || atBat.length < 2); seed += 1) {
      const events = await playNewEngineGame(seed);
      const last = events.findLast(({ kind }) => kind === "pitch" || kind === "steal")!;
      const list = walksOff({ last, stage: null }) ? atBat : inField;
      if (list.length >= 4) continue;
      const before = events[events.indexOf(last) - 1];
      list.push({
        last,
        stage: stageAfter(buildPlayScript(before, { stage: null, pacing: "realistic" })),
      });
    }
  });

  it("finds games won in the field and at bat", () => {
    expect(inField.length).toBeGreaterThan(3);
    expect(atBat.length).toBeGreaterThan(1);
  });

  it("mobs the mound: pitcher and catcher in the middle, the team round them", () => {
    for (const ending of inField)
      for (const series of Object.values(DECIDER)) {
        const script = film(ending, series);
        const t = script.duration - 5;
        const crowd = jumping(script, t);
        const roles = crowd.map(({ role }) => role);
        expect(roles, label(script)).toEqual(expect.arrayContaining(["P", "C", "1B", "SS", "CF"]));
        expect(crowd.length, label(script)).toBeGreaterThan(12);
        for (const track of crowd) {
          const spot = sampleRoot(track, t).at;
          expect(distance(spot, [0, -15.6]), `${label(script)} ${track.role}`).toBeLessThan(4);
          if (track.role === "P" || track.role === "C")
            expect(distance(spot, [0, -15.6]), label(script)).toBeLessThan(0.6);
        }
      }
  });

  it("is bigger for a series than for a game, and biggest for the title", () => {
    for (const ending of [...inField, ...atBat]) {
      const [game, series, title] = [undefined, DECIDER.series, DECIDER.title].map((stakes) =>
        film(ending, stakes),
      );
      // The files of an ordinary win take their time to pass each other. This is a party instead.
      expect(party(series), label(game)).toBeGreaterThan(20);
      if (walksOff(ending)) expect(party(series), label(game)).toBeGreaterThan(party(game) + 2);
      expect(party(title), label(game)).toBeGreaterThan(party(game) + 5);
      expect(party(title), label(game)).toBeGreaterThan(party(series) + 6);
      const roars = ({ cues }: PlayScript) =>
        cues.filter((cue) => cue.kind === "crowd" && cue.reaction === "roar").length;
      expect(roars(title), label(game)).toBeGreaterThan(roars(series));
      expect(roars(series), label(game)).toBeGreaterThan(roars(game));
    }
  });

  it("changes nothing about any other game", () => {
    for (const ending of [...inField, ...atBat]) {
      const plain = film(ending);
      const opener = film(ending, OPENER);
      expect(opener.actors).toEqual(plain.actors);
      expect(opener.shots).toEqual(plain.shots);
      expect(opener.cues).toEqual(plain.cues);
      expect(opener.duration).toBe(plain.duration);
    }
  });

  it("stays in the dugout until the last out is public", () => {
    for (const ending of [...inField, ...atBat]) {
      const script = film(ending, DECIDER.title);
      for (const mate of script.actors.filter(({ role }) => role.startsWith("mate_"))) {
        const { at } = sampleRoot(mate, script.revealAt);
        expect(distance(at, dugoutSpot(mate.team!)), `${label(script)} ${mate.role}`).toBeLessThan(
          7,
        );
      }
      const early = script.shots.filter(
        ({ kind, t }) => kind === "gathering" && t < script.revealAt,
      );
      expect(early).toEqual([]);
    }
  });

  it("leaves nobody standing inside anybody else", () => {
    const close: string[] = [];
    for (const ending of [...inField, ...atBat]) {
      const script = film(ending, DECIDER.title);
      for (let t = script.revealAt + 1; t < script.duration; t += 0.5) {
        const here = script.actors.filter(
          ({ team, visible, role }) =>
            team !== null && !/^(bench|pen)_/.test(role) && visible[0] <= t && t < visible[1],
        );
        const spots = here.map((track) => ({ track, at: sampleRoot(track, t).at }));
        spots.forEach((a, i) =>
          spots.slice(i + 1).forEach((b) => {
            if (distance(a.at, dugoutSpot(a.track.team!)) < 7.5) return;
            if (distance(a.at, b.at) < 0.28)
              close.push(`${label(script)} ${a.track.role} ${b.track.role}`);
          }),
        );
      }
    }
    // People bump into each other as the pile forms, but nobody stays there.
    expect(close.filter((pair, i) => close.indexOf(pair) !== i)).toEqual([]);
  });

  it.each(["realistic", "brisk", "fast"] as const)(
    "never drags or flashes at %s pace",
    (pacing) => {
      for (const ending of [...inField, ...atBat])
        for (const series of Object.values(DECIDER)) {
          const script = film(ending, series, pacing);
          const times = [...script.shots.map(({ t }) => t), script.duration];
          times.slice(1).forEach((t, i) => {
            if (times[i] < script.revealAt + 1) return;
            expect(t - times[i], `${label(script)} ${script.shots[i].kind}`).toBeGreaterThan(0.95);
            expect(t - times[i], `${label(script)} ${script.shots[i].kind}`).toBeLessThan(8.5);
          });
          const final = script.cues.find((cue) => cue.kind === "booth" && cue.beat === "final")!;
          expect(final.t).toBeLessThan(script.duration);
          if (pacing === "fast") expect(party(script), label(script)).toBeLessThan(16);
        }
    },
  );

  it("fits in the pool of drawn people", () => {
    for (const ending of [...inField, ...atBat]) {
      const { actors } = film(ending, DECIDER.title);
      expect(actors.filter(({ role }) => !role.startsWith("pen_")).length).toBeLessThanOrEqual(44);
    }
  });
});
