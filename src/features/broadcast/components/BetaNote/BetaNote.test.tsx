import { theme } from "@shared/theme";
import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { beforeEach, expect, it } from "vitest";

import BetaNote from ".";

const note = (
  <ThemeProvider theme={theme}>
    <BetaNote />
  </ThemeProvider>
);

beforeEach(() => localStorage.clear());

it("says that 3D is in beta until it is dismissed, and never again", () => {
  const { unmount } = render(note);
  expect(screen.getByTestId("beta-note")).toHaveTextContent("3D Broadcast is in beta.");
  fireEvent.click(screen.getByRole("button", { name: "Got it" }));
  expect(screen.queryByTestId("beta-note")).toBeNull();
  unmount();
  render(note);
  expect(screen.queryByTestId("beta-note")).toBeNull();
});
