import { UniformScene } from "@feat/broadcast/renderer/UniformScene";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import UniformModel from ".";

vi.mock("@feat/broadcast/renderer/UniformScene", () => ({ UniformScene: { create: vi.fn() } }));
const create = vi.mocked(UniformScene.create);
const scene = { dress: vi.fn(), turn: vi.fn(), resize: vi.fn(), dispose: vi.fn() };
const team = {
  colors: { primary: "#4b2a7b", secondary: "#ffd700" },
  abbreviation: "EAG",
  player: "Smith",
};

beforeEach(() => {
  vi.clearAllMocks();
  create.mockResolvedValue(scene as unknown as UniformScene);
});

describe("UniformModel", () => {
  it("dresses the players again when a color changes", async () => {
    const { rerender } = render(<UniformModel {...team} />);
    expect(screen.getByText("Loading the players…")).toBeInTheDocument();
    await waitFor(() => expect(scene.dress).toHaveBeenCalledWith(team));
    const colors = { ...team.colors, primary: "#c8102e" };
    rerender(<UniformModel {...team} colors={colors} />);
    expect(scene.dress).toHaveBeenLastCalledWith({ ...team, colors });
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("turns the players with the slider", async () => {
    render(<UniformModel {...team} />);
    await waitFor(() => expect(scene.dress).toHaveBeenCalled());
    fireEvent.change(screen.getByLabelText("Turn the players"), { target: { value: "180" } });
    expect(scene.turn).toHaveBeenLastCalledWith(Math.PI);
  });

  it("frees the graphics card when it closes", async () => {
    const { unmount } = render(<UniformModel {...team} />);
    await waitFor(() => expect(scene.dress).toHaveBeenCalled());
    unmount();
    expect(scene.dispose).toHaveBeenCalledTimes(1);
  });

  it("says so when the players can't load", async () => {
    create.mockRejectedValue(new Error("offline"));
    render(<UniformModel {...team} />);
    expect(await screen.findByText(/couldn't load/)).toBeInTheDocument();
  });
});
