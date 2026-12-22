import { UniformScene } from "@blipit/scene3d/renderer/UniformScene";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import UniformModel from ".";

vi.mock("@blipit/scene3d/renderer/UniformScene", () => ({ UniformScene: { create: vi.fn() } }));
const create = vi.mocked(UniformScene.create);
const scene = { dress: vi.fn(), turn: vi.fn(), resize: vi.fn(), dispose: vi.fn() };
const team = {
  colors: { primary: "#4b2a7b", secondary: "#ffd700" },
  abbreviation: "EAG",
  player: "Smith",
  logo: { id: "ct_a", name: "Eagles", city: "Pomona", logo: { mascot: "eagle" } },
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
    await waitFor(() => expect(scene.dress).toHaveBeenLastCalledWith({ ...team, colors }));
    expect(scene.dress).toHaveBeenCalledTimes(2);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("dresses the players again when a mascot is picked, and when it is taken back", async () => {
    const { rerender } = render(<UniformModel {...team} />);
    await waitFor(() => expect(scene.dress).toHaveBeenCalledWith(team));
    for (const mascot of ["fox", undefined]) {
      const logo = { ...team.logo, logo: mascot ? { mascot } : undefined };
      rerender(<UniformModel {...team} logo={logo} />);
      await waitFor(() => expect(scene.dress).toHaveBeenLastCalledWith({ ...team, logo }));
    }
    // The same logo in a new object is nothing new.
    rerender(<UniformModel {...team} logo={{ ...team.logo, logo: undefined }} />);
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(scene.dress).toHaveBeenCalledTimes(3);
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
    create.mockResolvedValue(scene as unknown as UniformScene);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(scene.dress).toHaveBeenCalledWith(team));
    expect(screen.queryByText(/couldn't load/)).not.toBeInTheDocument();
  });

  it("offers to try again when the graphics card drops the picture", async () => {
    const { container, rerender } = render(<UniformModel {...team} />);
    await waitFor(() => expect(scene.dress).toHaveBeenCalled());
    fireEvent(container.querySelector("canvas")!, new Event("webglcontextlost"));
    // Picking another color must not bring back an empty picture.
    rerender(<UniformModel {...team} abbreviation="NEW" />);
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(scene.dress).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("throws away players that finish loading after it closed", async () => {
    let finish = (_: UniformScene) => {};
    create.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { unmount } = render(<UniformModel {...team} />);
    await waitFor(() => expect(create).toHaveBeenCalled());
    unmount();
    finish(scene as unknown as UniformScene);
    await waitFor(() => expect(scene.dispose).toHaveBeenCalledTimes(1));
    expect(scene.dress).not.toHaveBeenCalled();
  });
});
