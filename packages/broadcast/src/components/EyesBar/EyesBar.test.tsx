import { theme } from "@shared/theme";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { EyesControls } from "../props";
import EyesBar from ".";
import { EXPLAINED_MS, QUIET_MS } from "./useExplained";

const setUp = (idle: boolean, dismissed = false) => {
  const listeners = new Set<() => void>();
  const eyes: EyesControls = {
    choice: { kind: "role", role: "C" },
    onCover: () => {},
    onAttempt: (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
  const onTakeSeat = vi.fn();
  render(
    <ThemeProvider theme={theme}>
      <EyesBar
        eyes={eyes}
        who="Catcher"
        idle={idle}
        dismissed={dismissed}
        onChangePerson={() => {}}
        onTakeSeat={onTakeSeat}
      />
    </ThemeProvider>,
  );
  return { onTakeSeat, tryToTurn: () => act(() => listeners.forEach((listener) => listener())) };
};
const bar = () => screen.getByTestId("broadcast-eyes");
const told = () => screen.getByTestId("eyes-locked");
const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

describe("the bar while looking through somebody's eyes", () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it("says nothing until the viewer tries to turn the view, then why it stays, and leaves", () => {
    const { tryToTurn } = setUp(true);
    expect(bar()).toHaveStyle({ opacity: "0" });
    expect(told()).toBeEmptyDOMElement();
    expect(told()).toHaveAttribute("role", "status");
    tryToTurn();
    expect(bar()).toHaveStyle({ opacity: "1" });
    expect(told()).toHaveTextContent("You see what they see. To look around, take a seat.");
    wait(EXPLAINED_MS);
    expect(told()).toBeEmptyDOMElement();
    expect(bar()).toHaveStyle({ opacity: "0" });
  });

  it("does not come back with every drag", () => {
    const { tryToTurn } = setUp(true);
    tryToTurn();
    wait(EXPLAINED_MS);
    tryToTurn();
    expect(told()).toBeEmptyDOMElement();
    wait(QUIET_MS);
    tryToTurn();
    expect(told()).not.toBeEmptyDOMElement();
  });

  it("explains itself also to somebody who tapped the controls away", () => {
    const { tryToTurn } = setUp(true, true);
    expect(bar()).toHaveStyle({ opacity: "0" });
    tryToTurn();
    expect(bar()).toHaveStyle({ opacity: "1" });
  });

  it("leads to a seat, and stays while somebody is on that button", () => {
    const { onTakeSeat, tryToTurn } = setUp(false);
    expect(screen.queryByRole("button", { name: "Take a seat" })).toBeNull();
    tryToTurn();
    const seat = screen.getByRole("button", { name: "Take a seat" });
    act(() => seat.focus());
    wait(EXPLAINED_MS);
    expect(seat).toBeInTheDocument();
    fireEvent.click(seat);
    expect(onTakeSeat).toHaveBeenCalledOnce();
    act(() => seat.blur());
    wait(EXPLAINED_MS);
    expect(screen.queryByRole("button", { name: "Take a seat" })).toBeNull();
  });
});
