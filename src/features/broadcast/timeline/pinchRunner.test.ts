import { distance, dugoutSpot } from "@blipit/scene3d/field/geometry";
import { sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { PinchRunnerEvent, PlayEvent } from "@feat/gameplay/context/playEvents";
import { withPlayEvents } from "@feat/gameplay/context/playEvents";
import reducerFactory from "@feat/gameplay/context/reducer";
import { describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

import { besideBag } from "./baserunning";
import { buildPlayScript } from "./buildScript";
import type { Stage } from "./stage";
import { leadOff, stageAfter } from "./stage";

const PACES = ["realistic", "brisk", "fast"] as const;
const step = withPlayEvents(reducerFactory(() => {}));

/** What the engine reports when a manager runs for whoever is on this base. */
const runFor = (event: PlayEvent, base: 0 | 1 | 2): PlayEvent | null => {
  const game = event.after;
  const team = game.atBat;
  const id = game.baseLayout[base] ? game.baseRunnerIds?.[base] : null;
  const lineupIdx = id ? game.lineupOrder[team].indexOf(id) : -1;
  if (lineupIdx < 0 || game.gameOver) return null;
  const payload = {
    teamIdx: team,
    kind: "batter" as const,
    lineupIdx,
    benchPlayerId: game.rosterBench[team][0],
  };
  const sim = { game, events: [], nextSeq: event.seq + 1 };
  return step(sim, { type: "make_substitution", payload }).events.at(-1) ?? null;
};

interface Change {
  before: PlayEvent;
  event: PinchRunnerEvent;
  next: PlayEvent;
}

/** A few pinch runners for each base and each side, after different plays. */
const changes: Change[] = [];
for (const seed of [2, 5, 42]) {
  const { events } = playGame(seed);
  events.forEach((before, i) => {
    for (const base of [0, 1, 2] as const) {
      const event = runFor(before, base);
      const alike = changes.filter(
        (c) => c.event.base === base && c.event.team === event?.battingTeam,
      );
      if (event?.kind !== "pinch_runner" || !events[i + 1] || alike.length >= 5) continue;
      // Different plays leave the old runner in different places.
      if (alike.some((c) => events.includes(c.before) && events.indexOf(c.before) > i - 9))
        continue;
      changes.push({ before, event, next: events[i + 1] });
    }
  });
}

const who = (script: PlayScript, id: string): ActorTrack =>
  script.actors.find(({ playerId }) => playerId === id)!;
const nameOf = ({ event }: Change) => `#${event.seq} base ${event.base} team ${event.team}`;
const film = (change: Change, pacing: (typeof PACES)[number], alone = false) => {
  const stage: Stage | null = alone
    ? null
    : stageAfter(buildPlayScript(change.before, { stage: null, pacing }));
  return buildPlayScript(change.event, { stage, pacing });
};

describe.each(PACES)("a pinch runner, %s", (pacing) => {
  it("comes from the dugout to the base, and the old runner makes room", async () => {
    expect(new Set(changes.map(({ event }) => `${event.team}${event.base}`)).size).toBe(6);
    for (const change of changes) {
      await takeTurn();
      for (const alone of [true, false]) {
        const { event } = change;
        const script = film(change, pacing, alone);
        const [fresh, old] = [who(script, event.inId), who(script, event.outId)];
        const { duration } = script;
        const end = sampleRoot(fresh, duration).at;
        const label = `${nameOf(change)} ${alone}`;
        const near = Math.min(
          distance(end, besideBag(event.base)),
          distance(end, leadOff(event.base).at),
        );
        expect(near, label).toBeLessThan(2.6);
        if (pacing === "realistic")
          expect(distance(sampleRoot(fresh, 0).at, dugoutSpot(event.team)), label).toBeLessThan(
            9.5,
          );
        const start = sampleRoot(old, 0).at;
        const left = distance(sampleRoot(old, duration).at, start);
        expect(left, label).toBeGreaterThan(pacing === "realistic" ? 0.8 : 0);
        for (let t = 0; t < duration; t += 0.05) {
          const [a, b] = [sampleRoot(fresh, t), sampleRoot(old, t)];
          expect(distance(a.at, b.at), `${label} at ${t.toFixed(2)}`).toBeGreaterThan(0.8);
          expect(a.speed, label).toBeLessThan(7);
        }
      }
    }
  });

  it("is on that base for the next pitch, and the old runner is gone", async () => {
    for (const change of changes) {
      await takeTurn();
      const { event, next } = change;
      if (next.kind !== "pitch") continue;
      const swap = (ids: (string | null)[] | undefined) =>
        ids?.map((id) => (id === event.outId ? event.inId : id));
      const before = { ...next.before, baseRunnerIds: swap(next.before.baseRunnerIds) };
      const pitch = { ...next, before: before as typeof next.before };
      const script = buildPlayScript(pitch, { stage: stageAfter(film(change, pacing)), pacing });
      const runner = who(script, event.inId);
      expect(runner.role, nameOf(change)).toBe(`runner_${event.base + 1}`);
      const jump = distance(
        sampleRoot(runner, 0).at,
        sampleRoot(who(film(change, pacing), event.inId), 1e3).at,
      );
      expect(jump, nameOf(change)).toBeLessThan(0.5);
    }
  });

  it("keeps the picture on the new runner", () => {
    const { shots, revealAt, duration } = film(changes[0], pacing);
    expect(shots.every(({ subject }) => subject === "relief")).toBe(true);
    expect(revealAt).toBeLessThan(duration);
  });
});

const finite = ({ actors }: PlayScript) =>
  actors.every(({ path }) => path.every(({ at }) => at.every(Number.isFinite)));

it("copes with an extra-innings runner nobody saw take the base", () => {
  const { event } = changes.find((change) => change.event.base === 1)!;
  // Everyone but the runner is on the field when the inning starts.
  const { players, holder } = stageAfter(buildPlayScript(event, { stage: null, pacing: "fast" }));
  const missing = [event.inId, event.outId];
  const stage = { holder, players: players.filter((p) => !missing.includes(p.playerId ?? "")) };
  for (const pacing of PACES) {
    const script = buildPlayScript(event, { stage, pacing });
    expect(finite(script), pacing).toBe(true);
    expect(who(script, event.outId).visible[1], pacing).toBeLessThanOrEqual(0);
  }
});

it.each(PACES)(
  "an extra-innings runner still coming in from the field has one body, %s",
  (pacing) => {
    const { event } = changes.find((change) => change.event.base === 1)!;
    const { players, holder } = stageAfter(buildPlayScript(event, { stage: null, pacing: "fast" }));
    const missing = [event.inId, event.outId];
    const [someone] = players;
    const at: [number, number] = [-30, -51];
    const fielder = {
      ...someone,
      role: "LF" as const,
      team: event.team,
      playerId: event.outId,
      at,
    };
    const stage = {
      holder,
      players: [...players.filter((p) => !missing.includes(p.playerId ?? "")), fielder],
    };
    const { actors } = buildPlayScript(event, { stage, pacing });
    const there = actors.filter(
      ({ path, visible }) => visible[1] > 0 && distance(path[0].at, at) < 0.5,
    );
    expect(there.map(({ playerId }) => playerId)).toEqual([event.outId]);
  },
);

it.each(PACES)(
  "a runner on the way off is not dropped when another change follows, %s",
  (pacing) => {
    for (const change of changes) {
      const first = film(change, pacing);
      const again = runFor(change.event, change.event.base === 0 ? 1 : change.event.base);
      const { after } = change.event;
      const shift = { ...change.event, before: after, kind: "defensive_shift" as const, on: false };
      const second = again ?? shift;
      const script = buildPlayScript(second, { stage: stageAfter(first), pacing });
      const leaving = who(script, change.event.outId);
      const last = sampleRoot(who(first, change.event.outId), first.duration).at;
      expect(leaving?.role, nameOf(change)).toMatch(/^exit_/);
      expect(distance(sampleRoot(leaving, 0).at, last), nameOf(change)).toBeLessThan(0.3);
      expect(finite(script)).toBe(true);
    }
  },
);
