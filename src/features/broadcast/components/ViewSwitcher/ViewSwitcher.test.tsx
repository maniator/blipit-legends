import * as React from "react";

import { theme } from "@shared/theme";
import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ViewSwitcher } from ".";

const watching = () => JSON.parse(localStorage.getItem("broadcastSettings")!).watching;

describe("ViewSwitcher", () => {
  beforeEach(() => localStorage.clear());

  it("offers radio, which works where 3D does not, and comes back to the picture", () => {
    const onViewChange = vi.fn();
    const ui = (view: "classic" | "broadcast", reason: string | null) => (
      <ThemeProvider theme={theme}>
        <ViewSwitcher view={view} onViewChange={onViewChange} unavailableReason={reason} />
      </ThemeProvider>
    );
    const { rerender } = render(ui("classic", "No WebGL 2."));
    fireEvent.click(screen.getByRole("radio", { name: "Radio" }));
    expect(onViewChange).toHaveBeenLastCalledWith("broadcast");
    expect(watching()).toBe("radio");
    rerender(ui("broadcast", "No WebGL 2."));
    expect(screen.getByRole("radio", { name: "Radio" })).toBeChecked();
    rerender(ui("broadcast", null));
    fireEvent.click(screen.getByRole("radio", { name: "3D Broadcast (Beta)" }));
    expect(watching()).toBe("tv");
  });

  it("keeps to two choices in a game's top row, unless 3D cannot be used", () => {
    const names = () => screen.getAllByRole<HTMLInputElement>("radio").map(({ value }) => value);
    const ui = (reason: string | null) => (
      <ThemeProvider theme={theme}>
        <ViewSwitcher compact view="classic" onViewChange={vi.fn()} unavailableReason={reason} />
      </ThemeProvider>
    );
    const { rerender, unmount } = render(ui(null));
    expect(names()).toEqual(["classic", "broadcast"]);
    rerender(ui("No WebGL 2."));
    expect(names()).toEqual(["classic", "broadcast", "radio"]);
    rerender(
      <ThemeProvider theme={theme}>
        <ViewSwitcher
          compact
          view="classic"
          onViewChange={vi.fn()}
          lastFailure="Lost connection."
        />
      </ThemeProvider>,
    );
    expect(names()).toContain("radio");
    unmount();
    localStorage.setItem("broadcastSettings", JSON.stringify({ watching: "radio" }));
    render(ui(null));
    expect(names()).toEqual(["classic", "radio"]);
  });

  it("switches view", () => {
    const onViewChange = vi.fn();
    render(
      <ThemeProvider theme={theme}>
        <ViewSwitcher view="classic" onViewChange={onViewChange} />
      </ThemeProvider>,
    );
    expect(screen.getByRole("radio", { name: "Classic" })).toBeChecked();
    fireEvent.click(screen.getByRole("radio", { name: "3D Broadcast (Beta)" }));
    expect(onViewChange).toHaveBeenCalledWith("broadcast");
  });

  it("lets 3D be tried again after a failed start", () => {
    const onViewChange = vi.fn();
    render(
      <ThemeProvider theme={theme}>
        <ViewSwitcher view="classic" onViewChange={onViewChange} lastFailure="Lost connection." />
      </ThemeProvider>,
    );
    expect(screen.getByRole("group", { name: "Game view" })).toHaveAccessibleDescription(
      "Lost connection.",
    );
    fireEvent.click(screen.getByRole("radio", { name: "3D Broadcast (Beta)" }));
    expect(onViewChange).toHaveBeenCalledWith("broadcast");
  });

  it("explains why 3D is unavailable", () => {
    render(
      <ThemeProvider theme={theme}>
        <ViewSwitcher
          view="classic"
          onViewChange={vi.fn()}
          unavailableReason="This browser does not support WebGL 2."
        />
      </ThemeProvider>,
    );
    expect(screen.getByRole("radio", { name: "3D Broadcast (Beta)" })).toBeDisabled();
    expect(screen.getByRole("group", { name: "Game view" })).toHaveAccessibleDescription(
      "This browser does not support WebGL 2.",
    );
  });
});
