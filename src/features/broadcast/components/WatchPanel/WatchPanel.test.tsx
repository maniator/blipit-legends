import * as React from "react";

import { DEFAULT_SEAT, FAVORITE_SEATS } from "@feat/broadcast/renderer/seat/seats";
import { theme } from "@shared/theme";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { beforeEach, describe, expect, it } from "vitest";

import { announcerChoice, useBroadcastSettings } from "../settings";
import WatchPanel from ".";

const Harness: React.FunctionComponent<{ problem?: string }> = ({ problem }) => {
  const [settings, setSettings] = useBroadcastSettings();
  return (
    <ThemeProvider theme={theme}>
      <WatchPanel settings={settings} onChange={setSettings} pictureProblem={problem} />
      <output>{JSON.stringify({ ...settings, announcers: announcerChoice(settings) })}</output>
    </ThemeProvider>
  );
};
const saved = () => JSON.parse(screen.getByRole("status").textContent!);
const way = (name: string) => screen.getByRole("radio", { name });

describe("ways to watch", () => {
  beforeEach(() => {
    localStorage.clear();
    render(<Harness />);
  });

  it("starts on television", () => {
    expect(way("TV")).toBeChecked();
    expect(screen.queryByTestId("seat-picker")).toBeNull();
  });

  it("brings the sound that belongs to each way", () => {
    fireEvent.click(way("Radio"));
    expect(saved()).toMatchObject({ watching: "radio", announcers: "radio" });
    fireEvent.click(way("Stadium seat"));
    expect(saved()).toMatchObject({ watching: "seat", announcers: "off" });
    fireEvent.click(way("TV"));
    expect(saved()).toMatchObject({ watching: "tv", announcers: "television" });
  });

  it("remembers the announcers that each way was left with", () => {
    cleanup();
    localStorage.setItem("broadcastSettings", JSON.stringify({ muted: { booth: true } }));
    render(<Harness />);
    fireEvent.click(way("Radio"));
    expect(saved()).toMatchObject({ announcers: "radio" });
    fireEvent.click(way("TV"));
    expect(saved()).toMatchObject({ watching: "tv", announcers: "off" });
  });

  it("offers only radio where 3D cannot run, and says why", () => {
    cleanup();
    render(<Harness problem="No WebGL 2 here." />);
    expect(way("TV")).toBeDisabled();
    expect(way("Stadium seat")).toBeDisabled();
    expect(way("Radio")).toBeEnabled();
    expect(screen.getByText("No WebGL 2 here.")).toBeInTheDocument();
  });

  it("chooses a seat by section, row, map or favorite", () => {
    fireEvent.click(way("Stadium seat"));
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
