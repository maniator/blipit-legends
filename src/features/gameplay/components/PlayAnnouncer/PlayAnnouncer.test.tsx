import type { ContextValue } from "@feat/gameplay/context/index";
import { GameContext } from "@feat/gameplay/context/index";
import type { PlayLine } from "@feat/gameplay/context/playLines";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { makeContextValue } from "@test/testHelpers";

import PlayAnnouncer from ".";

const line = (text: string, runs = 0): PlayLine => ({ inning: 1, half: 0, tag: "", text, runs });
const at = (overrides: Partial<ContextValue>) => (
  <GameContext.Provider
    value={makeContextValue({ gameInstanceId: "g1", teamLabels: ["Away", "Home"], ...overrides })}
  >
    <PlayAnnouncer />
  </GameContext.Provider>
);
const spoken = () => screen.getByRole("status");

describe("PlayAnnouncer", () => {
  it("reads out a new play, with the score when a run came in", () => {
    const { rerender } = render(at({ plays: [] }));
    expect(spoken()).toBeEmptyDOMElement();
    rerender(at({ plays: [line("Al Ortiz walks")] }));
    expect(spoken()).toHaveTextContent(/^Al Ortiz walks\.$/);
    rerender(at({ plays: [line("Al Ortiz walks"), line("Bo Reed doubles", 1)], score: [1, 0] }));
    expect(spoken()).toHaveTextContent(/^Bo Reed doubles\. Away 1, Home 0\.$/);
  });

  it("reads everything that came in together, such as a new pitcher and the next out", () => {
    const { rerender } = render(at({ plays: [] }));
    rerender(at({ plays: [line("Cy Lane comes in"), line("Al Ortiz strikes out")] }));
    expect(spoken()).toHaveTextContent(/^Cy Lane comes in\. Al Ortiz strikes out\.$/);
  });

  it("reads the same words again when they happen again", () => {
    const { rerender } = render(at({ plays: [] }));
    rerender(at({ plays: [line("Al Ortiz walks")] }));
    const first = spoken().firstChild;
    rerender(at({ plays: [line("Al Ortiz walks"), line("Al Ortiz walks")] }));
    expect(spoken().firstChild).not.toBe(first);
  });

  it("keeps quiet about what happened before the page or another game was opened", () => {
    const { rerender } = render(at({ plays: [line("Al Ortiz walks")] }));
    expect(spoken()).toBeEmptyDOMElement();
    rerender(at({ gameInstanceId: "g2", plays: [line("Bo Reed walks"), line("Cy Lane walks")] }));
    expect(spoken()).toBeEmptyDOMElement();
    const older = Array.from({ length: 40 }, () => line("Di Moss walks"));
    rerender(at({ gameInstanceId: "g2", plays: older }));
    expect(spoken()).toBeEmptyDOMElement();
  });
});
