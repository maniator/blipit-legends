import * as React from "react";

import { theme } from "@shared/theme";
import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { describe, expect, it, vi } from "vitest";

import { ViewSwitcher } from ".";

describe("ViewSwitcher", () => {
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
