import * as React from "react";

import { createBroadcastAudio } from "@feat/gameplay/broadcast/audio";
import { createBroadcastRenderer } from "@feat/gameplay/broadcast/renderer";
import { GameContext } from "@feat/gameplay/context/index";
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { makeContextValue } from "@test/testHelpers";

import BroadcastCanvas, { type BroadcastCanvasProps } from "./BroadcastCanvas";

vi.mock("@feat/gameplay/broadcast/renderer", () => ({ createBroadcastRenderer: vi.fn() }));
vi.mock("@feat/gameplay/broadcast/audio", () => ({ createBroadcastAudio: vi.fn() }));

const renderer = {
  update: vi.fn(),
  dispose: vi.fn(),
  setQuality: vi.fn(),
  setCamera: vi.fn(),
  setReducedMotion: vi.fn(),
};
const audio = { dispose: vi.fn(), setVolumes: vi.fn(), setPaused: vi.fn(), cue: vi.fn() };
const failure = vi.fn();
const props: BroadcastCanvasProps = {
  quality: "automatic",
  camera: "automatic",
  playback: { speed: 700, paused: true },
  volumes: { crowd: 0.5, ambience: 0.2, effects: 0.3 },
  customTeams: [],
  onFailure: failure,
};
const scene = (overrides: Partial<BroadcastCanvasProps> = {}) => (
  <GameContext.Provider value={makeContextValue()}>
    <BroadcastCanvas {...props} {...overrides} />
  </GameContext.Provider>
);

describe("BroadcastCanvas lifecycle", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(createBroadcastRenderer).mockResolvedValue(renderer);
    vi.mocked(createBroadcastAudio).mockReturnValue(audio);
  });

  it("initializes once, applies settings and sound changes, and disposes on unmount", async () => {
    const { rerender, unmount } = render(scene());
    expect(screen.getByRole("status")).toHaveTextContent("Loading players and stadium");
    await waitFor(() =>
      expect(screen.getByTestId("broadcast-viewport")).toHaveAttribute("data-ready", "true"),
    );
    expect(renderer.update).toHaveBeenLastCalledWith(
      expect.objectContaining({ play: null, paused: true }),
    );
    expect(audio.setVolumes).toHaveBeenCalledWith(props.volumes);
    const creation = vi.mocked(createBroadcastRenderer).mock.calls[0][0];
    creation.onCue?.("bat", { pan: 0.3 });
    expect(audio.cue).toHaveBeenCalledWith("bat", { pan: 0.3 });
    rerender(scene({ quality: "low", camera: "free", playback: { speed: 0, paused: false } }));
    expect(renderer.setQuality).toHaveBeenLastCalledWith("low");
    expect(renderer.setCamera).toHaveBeenLastCalledWith("free");
    expect(audio.setPaused).toHaveBeenLastCalledWith(true);
    expect(screen.getByText(/Drag to orbit/)).toBeVisible();
    expect(createBroadcastRenderer).toHaveBeenCalledTimes(1);
    unmount();
    expect(renderer.dispose).toHaveBeenCalledTimes(1);
    expect(audio.dispose).toHaveBeenCalledTimes(1);
    expect(creation.signal?.aborted).toBe(true);
  });

  it("reports asset or capability errors without rethrowing from the render effect", async () => {
    const error = new Error("missing asset");
    vi.mocked(createBroadcastRenderer).mockRejectedValueOnce(error);
    render(scene());
    await waitFor(() => expect(failure).toHaveBeenCalledWith(error));
  });

  it("disposes an asynchronously loaded renderer after the view has been unmounted", async () => {
    let resolve: (value: typeof renderer) => void = () => {};
    vi.mocked(createBroadcastRenderer).mockReturnValueOnce(
      new Promise((done) => {
        resolve = done;
      }),
    );
    const { unmount } = render(scene());
    unmount();
    await act(async () => resolve(renderer));
    expect(renderer.dispose).toHaveBeenCalledTimes(1);
    expect(failure).not.toHaveBeenCalled();
  });

  it("reports unavailable fullscreen in the accessible status area", async () => {
    render(scene());
    await waitFor(() => expect(screen.getByTestId("broadcast-fullscreen")).toBeEnabled());
    const viewport = screen.getByTestId("broadcast-viewport");
    Object.defineProperty(viewport, "requestFullscreen", { value: undefined });
    fireEvent.click(screen.getByTestId("broadcast-fullscreen"));
    expect(await screen.findByText("Fullscreen is unavailable on this device.")).toBeVisible();
  });
});
