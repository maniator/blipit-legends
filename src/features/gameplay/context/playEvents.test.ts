import type { GameAction, State } from "@feat/gameplay/context/index";
import type { PitchEvent, PlayEvent, StealEvent } from "@feat/gameplay/context/playEvents";
import {
  derivePlayEvent,
  PLAY_EVENT_BUFFER,
  withPlayEvents,
} from "@feat/gameplay/context/playEvents";
import { appLog } from "@shared/utils/logger";
import { describe, expect, it, vi } from "vitest";

import { makeMatchupState, playGame, substitutionEvent } from "@test/helpers/broadcast";

const SEEDS = Array.from({ length: 12 }, (_, i) => i * 7919 + 3);

type FieldEvent = PitchEvent | StealEvent;
const isField = (e: PlayEvent): e is FieldEvent => e.kind === "pitch" || e.kind === "steal";

describe("play events over complete games", () => {
  const games = SEEDS.map((seed) => playGame(seed));
  const fieldEvents = games.flatMap((g) => g.events.filter(isField));

  it("finishes every game and reports exactly one game-ending event", () => {
    for (const g of games) {
      expect(g.final.gameOver).toBe(true);
      const ends = g.events.filter((e) => isField(e) && e.endsGame);
      expect(ends).toHaveLength(1);
      expect(g.events[g.events.length - 1]).toBe(ends[0]);
    }
  });

  it("accounts for every run and every out", () => {
    for (const g of games) {
      const runs = [0, 0];
      let outs = 0;
      for (const e of g.events.filter(isField)) {
        runs[e.battingTeam] += e.runs;
        expect(e.moves.filter((m) => m.to === "home")).toHaveLength(e.runs);
        expect(e.moves.filter((m) => m.to === "out")).toHaveLength(e.outs);
        outs += e.outs;
        if (e.endsHalf) {
          expect(outs).toBe(3);
          outs = 0;
        } else {
          expect(e.after.outs).toBe(outs);
        }
      }
      expect(runs).toEqual(g.final.score);
    }
  });

  it("leaves runners on exactly the bases the picture says are occupied", () => {
    for (const e of fieldEvents) {
      if (e.endsHalf) continue;
      const occupied = [0, 0, 0];
      for (const m of e.moves) if (typeof m.to === "number") occupied[m.to] = 1;
      expect(occupied).toEqual(e.after.baseLayout.map((b) => (b ? 1 : 0)));
    }
  });

  it("keeps each known runner's identity attached to their destination", () => {
    for (const e of fieldEvents) {
      if (e.endsHalf) continue;
      for (const m of e.moves) {
        const recorded = typeof m.to === "number" ? e.after.baseRunnerIds[m.to] : null;
        if (recorded && m.playerId) expect(m.playerId).toBe(recorded);
      }
    }
  });

  it("numbers events without gaps", () => {
    for (const g of games)
      expect(g.events.map((e) => e.seq)).toEqual(g.events.map((_, i) => i + 1));
  });

  it("covers steals, substitutions and every kind of pitch", () => {
    const all = games.flatMap((g) => g.events);
    const outcomes = new Set(all.map((e) => (e.kind === "pitch" ? e.outcome : e.kind)));
    for (const o of ["ball", "called_strike", "swinging_strike", "foul", "in_play", "steal"])
      expect(outcomes).toContain(o);
    expect(all.some((e) => e.kind === "pitching_change")).toBe(true);
  });

  it("gives every pitch the location recorded for that very pitch", () => {
    const pitches = games.flatMap((g) => g.events.filter((e) => e.kind === "pitch"));
    for (const e of pitches) {
      const record = e.after.atBatPitches!.at(-1)!;
      expect(record.pitchKey).toBe(e.before.pitchKey);
      expect(record.outcome).toBe(e.outcome);
      expect(e.location).toEqual(record.location);
    }
    const results = new Set(pitches.map((e) => e.result));
    for (const result of ["walk", "strikeout", "single"]) expect(results).toContain(result);
    expect(pitches.some((e) => e.contact === "bunt")).toBe(true);
    expect(pitches.some((e) => e.endsHalf)).toBe(true);
  });

  it("has no location for a pitch that recorded none", () => {
    const { before, after, seq } = games[0].events.find((e) => e.kind === "pitch")!;
    const unrecorded = { ...after, atBatPitches: undefined };
    const event = derivePlayEvent(before, { type: "wait" }, unrecorded, seq);
    expect(event).toMatchObject({ kind: "pitch", location: null });
  });
});

describe("derivePlayEvent on a lineup change", () => {
  const on = (state: State, teamIdx: 0 | 1, lineupIdx: number) => {
    const payload = {
      teamIdx,
      lineupIdx,
      kind: "batter" as const,
      benchPlayerId: state.rosterBench[teamIdx][0],
    };
    return substitutionEvent(state, payload, 1);
  };
  const fresh = makeMatchupState();
  const [first, second] = fresh.lineupOrder[0];
  const onSecond: State = {
    ...fresh,
    baseLayout: [0, 1, 0],
    baseRunnerIds: [null, first, null],
  };

  it("is a pinch runner when the player replaced is on base", () => {
    expect(on(onSecond, 0, 0)).toMatchObject({
      kind: "pinch_runner",
      team: 0,
      base: 1,
      outId: first,
      inId: fresh.rosterBench[0][0],
    });
  });

  it("is a pinch hitter for anybody else", () => {
    expect(on(onSecond, 0, 1)).toMatchObject({ kind: "pinch_hitter", outId: second });
    expect(on(onSecond, 1, 0)?.kind).toBe("pinch_hitter");
    expect(on({ ...onSecond, baseLayout: [0, 0, 0] }, 0, 0)?.kind).toBe("pinch_hitter");
  });
});

describe("withPlayEvents", () => {
  it("ignores a prompt that changes nothing", () => {
    const state = makeMatchupState();
    const step = withPlayEvents(() => state);
    const sim = { game: state, events: [] as PlayEvent[], nextSeq: 1 };
    expect(step(sim, { type: "set_pending_decision", payload: { kind: "bunt" } })).toBe(sim);
    expect(step(sim, { type: "set_one_pitch_modifier", payload: "take" })).toBe(sim);
  });

  it("keeps the game's result when a move cannot be described", () => {
    const logged = vi.spyOn(appLog, "error").mockImplementation(() => {});
    const before = makeMatchupState();
    const after = { ...before, outs: 1 };
    const sim = withPlayEvents(() => after)({ game: before, events: [], nextSeq: 4 }, {
      type: "steal_attempt",
    } as GameAction);
    expect(sim.game).toBe(after);
    expect(sim.nextSeq).toBe(5);
    expect(sim.events).toMatchObject([{ kind: "session", seq: 4, after }]);
    expect(logged).toHaveBeenCalledOnce();
  });

  it("bounds the event buffer", () => {
    let n = 0;
    const step = withPlayEvents((state) => ({ ...state, pitchKey: ++n }));
    let sim = { game: makeMatchupState(), events: [] as PlayEvent[], nextSeq: 1 };
    for (let i = 0; i < PLAY_EVENT_BUFFER + 20; i++) sim = step(sim, { type: "foul" });
    expect(sim.events).toHaveLength(PLAY_EVENT_BUFFER);
    expect(sim.events[PLAY_EVENT_BUFFER - 1].seq).toBe(PLAY_EVENT_BUFFER + 20);
  });
});
