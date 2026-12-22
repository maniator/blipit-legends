import * as React from "react";

import { DEFAULT_SEAT, FAVORITE_SEATS } from "@blipit/scene3d/renderer/seat/seats";
import { theme } from "@shared/theme";
import { fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { beforeEach, describe, expect, it } from "vitest";

import { useBroadcastSettings } from "../settings";
import SeatPicker from ".";

const Harness: React.FunctionComponent = () => {
  const [settings, setSettings] = useBroadcastSettings();
  return (
    <ThemeProvider theme={theme}>
      <SeatPicker seat={settings.seat} onChoose={(seat) => setSettings({ seat })} />
      <output>{JSON.stringify(settings)}</output>
    </ThemeProvider>
  );
};
const saved = () => JSON.parse(screen.getByRole("status").textContent!);

describe("the seat picker", () => {
  beforeEach(() => {
    localStorage.clear();
    render(<Harness />);
  });

  it("chooses a seat by section, row, map or favorite", () => {
    fireEvent.change(screen.getByRole("combobox", { name: "Section" }), {
      target: { value: "30" },
    });
    expect(saved().seat).toMatchObject({ section: 30, row: DEFAULT_SEAT.row });
    const slider = (name: string) => screen.getByRole<HTMLInputElement>("slider", { name });
    const toTheEnd = (name: string) =>
      fireEvent.change(slider(name), { target: { value: slider(name).max } });
    toTheEnd("Row, front to back");
    toTheEnd("Seat along the row");
    expect(saved().seat).toEqual({ section: 30, row: 1, place: 1 });
    fireEvent.click(document.querySelector("[data-section='12']")!);
    expect(saved().seat).toMatchObject({ section: 12, row: 1 });
    const upper = FAVORITE_SEATS.find(({ label }) => label === "Upper deck")!;
    fireEvent.click(screen.getByRole("button", { name: "Upper deck" }));
    expect(saved().seat).toEqual(upper.seat);
    expect(screen.getByRole("button", { name: "Upper deck" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
