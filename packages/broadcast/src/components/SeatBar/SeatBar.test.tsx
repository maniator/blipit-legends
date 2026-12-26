import type { Attention } from "@blipit/scene3d/renderer/seat/gaze";
import { theme } from "@shared/theme";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { describe, expect, it } from "vitest";

import type { BroadcastGraphic } from "../graphics/graphic";
import SeatCall from "../SeatCall";
import SeatBar from ".";

const setUp = (idle: boolean, dismissed = false) => {
  let at: Attention = "play";
  const listeners = new Set<() => void>();
  const look = (to: Attention) => {
    at = to;
    listeners.forEach((listener) => listener());
  };
  const seat = {
    onCover: () => {},
    onLook: look,
    attention: () => at,
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
  };
  render(
    <ThemeProvider theme={theme}>
      <SeatBar seat={seat} idle={idle} dismissed={dismissed} onChangeSeat={() => {}} />
    </ThemeProvider>,
  );
  return look;
};

describe("the bar in a seat", () => {
  it("turns to the big screen and back to the play", () => {
    setUp(false);
    fireEvent.click(screen.getByRole("button", { name: "Big screen" }));
    expect(screen.getByRole("button", { name: "Big screen" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    fireEvent.click(screen.getByRole("button", { name: "Watch the play" }));
    expect(screen.getByRole("button", { name: "Big screen" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
  });

  it("stays in sight while the viewer looks away from the play", () => {
    const look = setUp(true);
    const bar = screen.getByTestId("broadcast-seat");
    expect(bar).toHaveStyle({ opacity: "0" });
    act(() => look("own"));
    expect(bar).toHaveStyle({ opacity: "1" });
  });

  it("goes when the viewer taps it away, wherever they look", () => {
    const look = setUp(true, true);
    act(() => look("own"));
    expect(screen.getByTestId("broadcast-seat")).toHaveStyle({ opacity: "0" });
  });
});

describe("what a fan is told", () => {
  const graphic = (kind: BroadcastGraphic["kind"]): BroadcastGraphic => ({
    id: "1",
    kind,
    team: 0,
    title: "Double",
    detail: "Two runs score",
    people: [],
    hold: 3,
    weight: 2,
  });
  const ui = (kind: BroadcastGraphic["kind"]) => (
    <ThemeProvider theme={theme}>
      <SeatCall graphic={graphic(kind)} />
    </ThemeProvider>
  );

  it("is how plays end, not every pitch", () => {
    const { rerender } = render(ui("play"));
    expect(screen.getByTestId("seat-call")).toHaveTextContent("Double Two runs score");
    rerender(ui("pitch"));
    expect(screen.queryByTestId("seat-call")).toBeNull();
  });
});
