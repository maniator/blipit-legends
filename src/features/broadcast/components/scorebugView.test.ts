import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { describe, expect, it } from "vitest";

import { makeMatchupState, playGame } from "@test/helpers/broadcast";
import { startNewEngineGame } from "@test/helpers/newEngine";

import { EMPTY_HISTORY } from "./graphics/atBatHistory";
import { buildGraphics } from "./graphics/buildGraphics";
import { describeSituation, pitchReading, scorebugView, thirdOutView } from "./scorebugView";

describe("scorebugView", () => {
  it("describes a full situation in words", () => {
    const state = makeMatchupState();
    const [first, , third] = state.lineupOrder[1];
    const view = scorebugView({
      ...state,
      atBat: 1,
      inning: 11,
      score: [4, 3],
      balls: 3,
      strikes: 1,
      outs: 2,
      baseLayout: [1, 0, 1],
      baseRunnerIds: [first, null, third],
      batterIndex: [0, 4],
      pitcherPitchCount: [1, 55],
    });
    expect(describeSituation(view, ["Harbor Kites", "Mesa Foxes"])).toBe(
      "Bottom of the 11th. Harbor Kites 4, Mesa Foxes 3. 3 balls, 1 strike, 2 outs. " +
        "Catcher on first, Second Baseman on third. Shortstop batting. " +
        "Starting Pitcher pitching, 1 pitch.",
    );
  });

  it("keeps an occupied base occupied when the runner is unknown", () => {
    const view = scorebugView({ ...makeMatchupState(), baseLayout: [0, 1, 0] });
    expect(view.bases[1]).toEqual({ occupied: true, runner: "Runner" });
  });
});

describe("thirdOutView", () => {
  const { events } = playGame(7);
  const halfEnders = events.filter(
    (e) => (e.kind === "pitch" || e.kind === "steal") && e.endsHalf && e.outs > 0,
  );

  it("holds the finished half with three outs", () => {
    expect(halfEnders.length).toBeGreaterThan(15);
    for (const event of halfEnders) {
      expect(thirdOutView(event)).toMatchObject({
        inning: event.inning,
        half: event.battingTeam,
        outs: 3,
        score: event.after.score,
        final: false,
      });
    }
  });

  it("does not apply to any other event", () => {
    for (const event of events.filter((e) => !halfEnders.includes(e))) {
      expect(thirdOutView(event)).toBeNull();
    }
  });
});

describe("pitchReading", () => {
  it("reads every pitch of a game on the engine, the ones with a steal too", () => {
    const plays = new Map<number, PlayEvent>();
    for (const seed of [11, 12, 13]) {
      const game = startNewEngineGame(seed);
      const add = () => game.events().forEach((e) => plays.set(seed * 1e4 + e.seq, e));
      game.playOut(add);
    }
    const kinds = new Set<string>();
    for (const play of plays.values()) {
      const thrown = play.kind === "pitch" && play.outcome !== "intentional_walk";
      if (!thrown && play.kind !== "steal") {
        expect(pitchReading(play)).toBeNull();
        continue;
      }
      kinds.add(play.kind);
      expect(pitchReading(play)).toMatch(/^\d+ mph [A-Z]/);
      const card = buildGraphics(play, EMPTY_HISTORY).find(({ kind }) => kind === "pitch");
      // The score box names it already.
      if (card) expect(card.detail).toBeNull();
    }
    expect([...kinds].sort()).toEqual(["pitch", "steal"]);
  });

  it("reads the speed of a pitch played on screen", () => {
    const readings = playGame(7).events.map(pitchReading).filter(Boolean);
    expect(readings.length).toBeGreaterThan(0);
    expect(readings[0]).toMatch(/^\d+ mph [A-Z]/);
  });
});
