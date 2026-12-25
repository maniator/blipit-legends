import { theme } from "@shared/theme";
import { act, render, screen } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { describe, expect, it } from "vitest";

import type { EyesControls } from "../props";
import EyesBar from ".";

const setUp = (idle: boolean, dismissed = false) => {
  let at: ReturnType<EyesControls["attention"]> = "play";
  const listeners = new Set<() => void>();
  const eyes: EyesControls = {
    choice: { kind: "role", role: "C" },
    onCover: () => {},
    onFollow: () => {},
    attention: () => at,
    subscribe: (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  render(
    <ThemeProvider theme={theme}>
      <EyesBar
        eyes={eyes}
        who="Catcher"
        idle={idle}
        dismissed={dismissed}
        onChangePerson={() => {}}
      />
    </ThemeProvider>,
  );
  return () => {
    at = "own";
    listeners.forEach((listener) => listener());
  };
};

describe("the bar while looking through somebody's eyes", () => {
  it("steps aside with the other controls, but leaves the way back to whoever looks away", () => {
    const lookAway = setUp(true);
    const bar = screen.getByTestId("broadcast-eyes");
    expect(bar).toHaveStyle({ opacity: "0" });
    act(lookAway);
    expect(bar).toHaveStyle({ opacity: "1" });
  });

  it("goes when the viewer taps it away, wherever they look", () => {
    const lookAway = setUp(true, true);
    act(lookAway);
    expect(screen.getByTestId("broadcast-eyes")).toHaveStyle({ opacity: "0" });
  });
});
