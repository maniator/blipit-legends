import { GameContext } from "@feat/gameplay/context/index";
import { umpiresForSeed } from "@feat/gameplay/umpires/assignUmpires";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { makeContextValue } from "@test/testHelpers";

import UmpireCrew from ".";

const renderCrew = (umpires?: ReturnType<typeof umpiresForSeed>) =>
  render(
    <GameContext.Provider value={makeContextValue({ umpires })}>
      <UmpireCrew />
    </GameContext.Provider>,
  );

describe("UmpireCrew", () => {
  it("names all four umpires at their spots, and says nothing else about them", () => {
    const umpires = umpiresForSeed("abc");
    renderCrew(umpires);
    for (const spot of ["plate", "first", "second", "third"] as const) {
      expect(screen.getByTestId(`${spot}-umpire`).textContent).toBe(umpires[spot].name);
    }
  });

  it("starts folded into one line", () => {
    renderCrew(umpiresForSeed("abc"));
    expect(screen.getByTestId("umpire-crew")).not.toHaveAttribute("open");
  });

  it("renders nothing for a save made before umpires existed", () => {
    renderCrew(undefined);
    expect(screen.queryByTestId("umpire-crew")).not.toBeInTheDocument();
  });
});
