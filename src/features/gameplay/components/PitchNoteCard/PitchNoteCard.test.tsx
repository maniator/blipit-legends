import { GameContext } from "@feat/gameplay/context/index";
import type { PitchNote } from "@feat/gameplay/context/newEngine";
import { PitchNotesContext } from "@feat/gameplay/context/newEngine";
import { setEngineTrial } from "@feat/gameplay/engineAdapter/switch";
import { render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";

import { makeContextValue } from "@test/testHelpers";

import PitchNoteCard from ".";
import { describePitch } from "./describe";

const note: PitchNote = {
  pitchKey: 4,
  batter: "Sam Hill",
  pitch: "slider",
  milesPerHour: 86,
  seen: { x: 0.5, y: 0 },
  crossed: { x: 1.2, y: -0.5 },
  swing: { bunt: false, lateMs: -9, aim: { x: 0.5, y: 0 } },
  result: "swingingStrike",
  offTheBat: null,
};

const renderCard = (notes: PitchNote[], pitchKey: number) =>
  render(
    <GameContext.Provider value={makeContextValue({ pitchKey })}>
      <PitchNotesContext.Provider value={notes}>
        <PitchNoteCard />
      </PitchNotesContext.Provider>
    </GameContext.Provider>,
  );

describe("PitchNoteCard", () => {
  afterEach(() => localStorage.clear());

  it("shows the last pitch to whoever tries out the new engine", () => {
    setEngineTrial(true);
    renderCard([note], 5);
    expect(screen.getByTestId("pitch-note")).toHaveTextContent("Sam Hill: slider, 86 mph");
    expect(screen.getByTestId("pitch-note")).toHaveTextContent("Swing and a miss.");
  });

  it("never tells more than the picture has shown", () => {
    setEngineTrial(true);
    renderCard([note, { ...note, pitchKey: 5, batter: "Al Next" }], 5);
    expect(screen.getByTestId("pitch-note")).toHaveTextContent("Sam Hill");
    expect(screen.queryByText(/Al Next/)).not.toBeInTheDocument();
  });

  it("isn't there for anybody else, or before the first pitch", () => {
    const { unmount } = renderCard([note], 5);
    expect(screen.queryByTestId("pitch-note")).not.toBeInTheDocument();
    unmount();
    setEngineTrial(true);
    renderCard([], 0);
    expect(screen.queryByTestId("pitch-note")).not.toBeInTheDocument();
  });
});

describe("a pitch in words", () => {
  it("tells where the ball went and how the bat missed it", () => {
    expect(describePitch(note)).toEqual({
      looked: "Looked like a strike. Crossed 5 in. lower and 7 in. farther right.",
      swung: "Swung 9 thousandths of a second early, 5 in. over and 7 in. left of the ball.",
      end: "Swing and a miss.",
    });
  });

  it("tells a pitch that was let go, a bunt, and a ball in play", () => {
    const honest = { ...note, crossed: note.seen };
    expect(describePitch({ ...honest, swing: null, result: "calledStrike" })).toEqual({
      looked: "Looked like a strike. Crossed right where it seemed to.",
      swung: "Let it go.",
      end: "Called strike.",
    });
    const hit = {
      ...honest,
      swing: { bunt: false as const, lateMs: 0, aim: note.seen },
      result: "inPlay" as const,
      offTheBat: { milesPerHour: 101, degreesUp: -4 },
    };
    expect(describePitch(hit)).toMatchObject({
      swung: "Swung right on time, right at the ball.",
      end: "In play, 101 mph off the bat, 4° down.",
    });
    expect(describePitch({ ...hit, swing: { bunt: true } }).swung).toBe("Tried to bunt.");
  });
});
