import * as React from "react";

import type { ContextValue } from "@feat/gameplay/context/index";
import { GameContext } from "@feat/gameplay/context/index";
import { theme } from "@shared/theme";
import { render } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { describe, expect, it } from "vitest";

import { makeContextValue } from "@test/testHelpers";

import Diamond from ".";

const renderWithContext = (ui: React.ReactElement, ctx: ContextValue = makeContextValue()) =>
  render(<GameContext.Provider value={ctx}>{ui}</GameContext.Provider>);

describe("Diamond", () => {
  it("renders without crashing", () => {
    const { container } = renderWithContext(<Diamond />);
    expect(container.firstChild).not.toBeNull();
  });

  it("renders with runners on all bases", () => {
    const { container } = renderWithContext(
      <Diamond />,
      makeContextValue({ baseLayout: [1, 1, 1] }),
    );
    expect(container.firstChild).not.toBeNull();
  });

  it("lights up a base only while a runner is on it", () => {
    const { container } = render(
      <ThemeProvider theme={theme}>
        <GameContext.Provider value={makeContextValue({ baseLayout: [1, 0, 0] })}>
          <Diamond />
        </GameContext.Provider>
      </ThemeProvider>,
    );
    // Mound, home, first, second, third, in that order.
    const diamond = container.querySelector('[data-testid="field-view"] > div > div');
    const [home, first, second, third] = [...(diamond?.children ?? [])]
      .slice(1, 5)
      .map((base) => getComputedStyle(base).backgroundColor);
    expect(second).toBe(home);
    expect(third).toBe(home);
    expect(first).not.toBe(home);
  });

  it("renders with no runners on bases", () => {
    const { container } = renderWithContext(
      <Diamond />,
      makeContextValue({ baseLayout: [0, 0, 0] }),
    );
    expect(container.firstChild).not.toBeNull();
  });
});
