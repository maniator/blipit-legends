import * as React from "react";

import { BroadcastPacer } from "@feat/gameplay/broadcast/model/pacing";
import { GameProviderWrapper } from "@feat/gameplay/context/index";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import type { BroadcastCanvasProps } from "./BroadcastCanvas";
import FieldView from "./FieldView";
import { useFieldViewMode } from "./useFieldViewMode";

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

function ViewHarness() {
  const { mode, setMode } = useFieldViewMode();
  const [pacer] = React.useState(() => new BroadcastPacer());
  return (
    <FieldView
      pacer={pacer}
      mode={mode}
      onModeChange={setMode}
      playback={{ speed: 700, paused: false }}
      customTeams={[]}
    />
  );
}

function mount() {
  return render(
    <GameProviderWrapper typedCommentary>
      <ViewHarness />
    </GameProviderWrapper>,
  );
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
    fireEvent.change(screen.getByRole("combobox", { name: "Time of day" }), {
      target: { value: "night" },
    });
    unmount();
    mount();
    await screen.findByTestId("broadcast-viewport");
    expect(screen.getByTestId("broadcast-camera")).toHaveValue("wide");
    expect(screen.getByTestId("broadcast-quality")).toHaveValue("low");
    expect(screen.getByRole("combobox", { name: "Time of day" })).toHaveValue("night");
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
    expect(screen.getByLabelText("Crowd volume")).toHaveValue("1");
    const panel = () => screen.getByText("Stadium audio").closest("details")!;
    panel().open = true;
    fireEvent.change(screen.getByLabelText("Sound effects volume"), { target: { value: "0.6" } });
    fireEvent.change(screen.getByTestId("field-view-mode"), { target: { value: "broadcast" } });
    await screen.findByTestId("broadcast-viewport");
    expect(panel().open).toBe(false);
    expect(screen.getByLabelText("Sound effects volume")).toHaveValue("0.6");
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

  it("keeps a consistent commentary style across views and restores", async () => {
    localStorage.setItem("commentaryStyle", JSON.stringify("unsupported"));
    const { unmount } = mount();
    const style = () => screen.getByLabelText("Commentary style");
    expect(style()).toHaveValue("tv");
    const voices = () => screen.getByLabelText("TV voices");
    expect(voices()).toHaveValue("device");
    fireEvent.change(voices(), { target: { value: "studio" } });
    fireEvent.change(style(), { target: { value: "radio" } });
    fireEvent.change(screen.getByTestId("field-view-mode"), { target: { value: "broadcast" } });
    await screen.findByTestId("broadcast-viewport");
    expect(style()).toHaveValue("radio");
    unmount();
    mount();
    expect(style()).toHaveValue("radio");
    expect(screen.queryByLabelText("TV voices")).toBeNull();
    fireEvent.change(style(), { target: { value: "tv" } });
    expect(voices()).toHaveValue("studio");
  });
  it("returns to Classic and permits retry even if preference storage cannot be written", async () => {
    localStorage.setItem("fieldViewMode", '"broadcast"');
    const storage = vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new DOMException("Quota exceeded", "QuotaExceededError");
    });
    try {
      mount();
      await screen.findByTestId("broadcast-viewport");
      fireEvent.click(screen.getByRole("button", { name: "Fail rendering" }));
      expect(screen.getByTestId("field-view-mode")).toHaveValue("classic");
      expect(screen.getByTestId("field-view")).toBeVisible();
      fireEvent.change(screen.getByTestId("field-view-mode"), { target: { value: "broadcast" } });
      expect(await screen.findByTestId("broadcast-viewport")).toBeVisible();
    } finally {
      storage.mockRestore();
    }
  });
});
