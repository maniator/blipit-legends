import * as React from "react";

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { BroadcastCanvasProps } from "./BroadcastCanvas";
import FieldView from "./FieldView";

vi.mock("@feat/gameplay/components/Diamond", () => ({
  default: () => <div data-testid="field-view" />,
}));
vi.mock("./BroadcastCanvas", () => ({
  default: (props: BroadcastCanvasProps) => (
    <div data-testid="broadcast-viewport">
      {props.camera} {props.quality}
      <button onClick={() => props.onFailure(new Error("WebGL unavailable"))}>
        Fail rendering
      </button>
    </div>
  ),
}));

function mount() {
  return render(<FieldView playback={{ speed: 700, paused: false }} customTeams={[]} />);
}

describe("FieldView", () => {
  beforeEach(() => localStorage.clear());

  it("starts in Classic and allows switching without remounting the game", async () => {
    mount();
    expect(screen.getByTestId("field-view")).toBeVisible();
    expect(screen.queryByTestId("broadcast-viewport")).not.toBeInTheDocument();
    fireEvent.change(screen.getByTestId("field-view-mode"), { target: { value: "broadcast" } });
    expect(await screen.findByTestId("broadcast-viewport")).toBeVisible();
    expect(screen.queryByTestId("field-view")).not.toBeInTheDocument();
    fireEvent.change(screen.getByTestId("field-view-mode"), { target: { value: "classic" } });
    expect(screen.getByTestId("field-view")).toBeVisible();
    expect(screen.queryByTestId("broadcast-viewport")).not.toBeInTheDocument();
    expect(localStorage.getItem("fieldViewMode")).toBe('"classic"');
  });

  it("persists camera and graphics settings and restores them", async () => {
    const { unmount } = mount();
    fireEvent.change(screen.getByTestId("field-view-mode"), { target: { value: "broadcast" } });
    await screen.findByTestId("broadcast-viewport");
    fireEvent.change(screen.getByTestId("broadcast-camera"), { target: { value: "wide" } });
    fireEvent.change(screen.getByTestId("broadcast-quality"), { target: { value: "low" } });
    unmount();
    mount();
    await screen.findByTestId("broadcast-viewport");
    expect(screen.getByTestId("broadcast-camera")).toHaveValue("wide");
    expect(screen.getByTestId("broadcast-quality")).toHaveValue("low");
    expect(screen.getByTestId("field-view-mode")).toHaveValue("broadcast");
  });

  it("falls back to Classic without page reload on renderer failure", async () => {
    mount();
    fireEvent.change(screen.getByTestId("field-view-mode"), { target: { value: "broadcast" } });
    await screen.findByTestId("broadcast-viewport");
    fireEvent.click(screen.getByRole("button", { name: "Fail rendering" }));
    expect(screen.getByTestId("broadcast-error")).toBeVisible();
    expect(screen.getByTestId("field-view")).toBeVisible();
    expect(screen.getByTestId("field-view-mode")).toHaveValue("classic");
    fireEvent.change(screen.getByTestId("field-view-mode"), { target: { value: "broadcast" } });
    await waitFor(() => expect(screen.queryByTestId("broadcast-error")).not.toBeInTheDocument());
    expect(await screen.findByTestId("broadcast-viewport")).toBeVisible();
  });
  it("persists independent stadium sound levels and migrates the original toggle", async () => {
    localStorage.setItem("broadcastAmbience", "true");
    const { unmount } = mount();
    fireEvent.change(screen.getByTestId("field-view-mode"), { target: { value: "broadcast" } });
    await screen.findByTestId("broadcast-viewport");
    expect(screen.getByLabelText("Crowd volume")).toHaveValue("1");
    expect(screen.getByLabelText("Stadium ambience volume")).toHaveValue("0");
    fireEvent.change(screen.getByLabelText("Stadium ambience volume"), {
      target: { value: "0.4" },
    });
    fireEvent.change(screen.getByLabelText("Sound effects volume"), { target: { value: "0.7" } });
    unmount();
    mount();
    await screen.findByTestId("broadcast-viewport");
    expect(screen.getByLabelText("Stadium ambience volume")).toHaveValue("0.4");
    expect(screen.getByLabelText("Sound effects volume")).toHaveValue("0.7");
  });
});
