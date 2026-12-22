import * as React from "react";

import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { readFileSync } from "node:fs";
import { MemoryRouter, Route, Routes } from "react-router";
import { expect, it } from "vitest";

import HelpPage from "../HelpPage";
import CreditsPage from "./index";

it("is one tap from Help and goes back there", async () => {
  const user = userEvent.setup();
  render(
    <MemoryRouter initialEntries={["/help"]}>
      <Routes>
        <Route path="/help" element={<HelpPage />} />
        <Route path="/credits" element={<CreditsPage />} />
      </Routes>
    </MemoryRouter>,
  );
  await user.click(screen.getByRole("link", { name: /credits/i }));
  expect(screen.getByRole("heading", { name: "Credits" })).toBeInTheDocument();
  await user.click(screen.getByRole("button", { name: /go back/i }));
  expect(screen.getByTestId("help-page")).toBeInTheDocument();
});

it("credits every outside project the asset record names", () => {
  const { container } = render(<CreditsPage />, { wrapper: MemoryRouter });
  const page = container.innerHTML;
  const record = readFileSync("docs/broadcast/assets.md", "utf8").split("## Evaluated")[0];
  const names = [
    "Rocketbox",
    "100STYLE",
    "MakeHuman",
    "ambientCG",
    "Qwen",
    "Kokoro",
    "Norworth",
    "Carnegie Mellon",
    "lamont-media",
    "3dscanx",
  ];
  for (const name of names) {
    expect(record).toContain(name);
    expect(page).toContain(name);
  }
  // CC BY 4.0 asks for the authors, a link to the license and a note of the changes.
  expect(page).toMatch(/Ian Mason, Sebastian Starke and Taku Komura.*fitted to our players/);
  expect(page).toContain("https://creativecommons.org/licenses/by/4.0/");
});
