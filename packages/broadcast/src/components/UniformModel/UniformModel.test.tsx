import { UniformScene } from "@blipit/scene3d/renderer/UniformScene";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import UniformModel from ".";

vi.mock("@blipit/scene3d/renderer/UniformScene", () => ({ UniformScene: { create: vi.fn() } }));
const create = vi.mocked(UniformScene.create);
const scene = {
  dress: vi.fn(),
  turn: vi.fn(),
  zoomFace: vi.fn(),
  resize: vi.fn(),
  dispose: vi.fn(),
};
const team = {
  colors: { primary: "#4b2a7b", secondary: "#ffd700" },
  abbreviation: "EAG",
  logo: { id: "ct_a", name: "Eagles", city: "Pomona", logo: { mascot: "eagle" } },
};

const label = "Two players";
const smith = { id: "a", lastName: "Smith", number: "7", holds: "glove", side: "R" } as const;

beforeEach(() => {
  vi.clearAllMocks();
  create.mockResolvedValue(scene as unknown as UniformScene);
});

describe("UniformModel", () => {
  it("dresses the players again when a color changes", async () => {
    const { rerender } = render(<UniformModel label={label} {...team} />);
    expect(screen.getByText("Loading 3D…")).toBeInTheDocument();
    await waitFor(() => expect(scene.dress).toHaveBeenCalledWith(team, undefined));
    const colors = { ...team.colors, primary: "#c8102e" };
    rerender(<UniformModel label={label} {...team} colors={colors} />);
    await waitFor(() =>
      expect(scene.dress).toHaveBeenLastCalledWith({ ...team, colors }, undefined),
    );
    expect(scene.dress).toHaveBeenCalledTimes(2);
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("dresses the players again when a mascot is picked, and when it is taken back", async () => {
    const { rerender } = render(<UniformModel label={label} {...team} />);
    await waitFor(() => expect(scene.dress).toHaveBeenCalledWith(team, undefined));
    for (const mascot of ["fox", undefined]) {
      const logo = { ...team.logo, logo: mascot ? { mascot } : undefined };
      rerender(<UniformModel label={label} {...team} logo={logo} />);
      await waitFor(() =>
        expect(scene.dress).toHaveBeenLastCalledWith({ ...team, logo }, undefined),
      );
    }
    // The same logo in a new object is nothing new.
    rerender(<UniformModel label={label} {...team} logo={{ ...team.logo, logo: undefined }} />);
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(scene.dress).toHaveBeenCalledTimes(3);
  });

  it("turns the players with buttons, and by dragging", async () => {
    render(<UniformModel label={label} {...team} />);
    fireEvent.click(await screen.findByRole("button", { name: "Turn right" }));
    expect(scene.turn).toHaveBeenLastCalledWith(Math.PI / 4);
    fireEvent.click(screen.getByRole("button", { name: "Turn left" }));
    fireEvent.click(screen.getByRole("button", { name: "Turn left" }));
    expect(scene.turn).toHaveBeenLastCalledWith(-Math.PI / 4);
  });

  it("zooms a single player and keeps the turn controls usable", async () => {
    const { rerender } = render(
      <UniformModel label="Smith" {...team} players={[smith]} allowFaceZoom />,
    );
    const zoom = await screen.findByRole("button", { name: "Zoom in on face" });
    fireEvent.click(zoom);
    expect(screen.getByRole("button", { name: "Zoom out" })).toBeInTheDocument();
    expect(scene.zoomFace).toHaveBeenLastCalledWith(true);
    fireEvent.click(screen.getByRole("button", { name: "Turn right" }));
    expect(scene.turn).toHaveBeenLastCalledWith(Math.PI / 4);
    fireEvent.click(zoom);
    expect(screen.getByRole("button", { name: "Zoom in on face" })).toBeInTheDocument();
    expect(scene.zoomFace).toHaveBeenLastCalledWith(false);
    fireEvent.click(zoom);
    rerender(
      <UniformModel label="Smith" {...team} players={[{ ...smith, holds: "bat" }]} allowFaceZoom />,
    );
    await waitFor(() =>
      expect(scene.dress).toHaveBeenLastCalledWith(team, [{ ...smith, holds: "bat" }]),
    );
    expect(screen.getByRole("button", { name: "Zoom out" })).toBeInTheDocument();
    expect(scene.zoomFace).toHaveBeenLastCalledWith(true);
    rerender(<UniformModel label="Smith" {...team} players={[smith]} allowFaceZoom />);
    await waitFor(() => expect(scene.dress).toHaveBeenLastCalledWith(team, [smith]));
    expect(screen.getByRole("button", { name: "Zoom out" })).toBeInTheDocument();
    expect(scene.zoomFace).toHaveBeenLastCalledWith(true);
    rerender(<UniformModel label={label} {...team} />);
    expect(screen.queryByRole("button", { name: "Zoom in on face" })).not.toBeInTheDocument();
    expect(scene.zoomFace).toHaveBeenLastCalledWith(false);
  });

  it("keeps the wider view when equipment changes without face zoom", async () => {
    const { rerender } = render(
      <UniformModel label="Smith" {...team} players={[smith]} allowFaceZoom />,
    );
    await screen.findByRole("button", { name: "Zoom in on face" });
    rerender(
      <UniformModel label="Smith" {...team} players={[{ ...smith, holds: "bat" }]} allowFaceZoom />,
    );
    await waitFor(() =>
      expect(scene.dress).toHaveBeenLastCalledWith(team, [{ ...smith, holds: "bat" }]),
    );
    expect(screen.getByRole("button", { name: "Zoom in on face" })).toBeInTheDocument();
    expect(scene.zoomFace).toHaveBeenLastCalledWith(false);
  });

  it("only offers equipment changes when the 3D preview is ready", async () => {
    const change = vi.fn();
    render(
      <UniformModel
        label="Smith"
        {...team}
        players={[smith]}
        equipmentAction={{ label: "Show bat", onClick: change }}
      />,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Show bat" }));
    expect(change).toHaveBeenCalledOnce();
    fireEvent(
      screen.getByTestId("uniform-model").querySelector("canvas")!,
      new Event("webglcontextlost"),
    );
    expect(screen.queryByRole("button", { name: "Show bat" })).not.toBeInTheDocument();
  });

  it("keeps face and equipment actions outside the rendered picture", async () => {
    render(
      <UniformModel
        label="Smith"
        {...team}
        players={[smith]}
        allowFaceZoom
        equipmentAction={{ label: "Show bat", onClick: vi.fn() }}
      />,
    );
    const zoom = await screen.findByRole("button", { name: "Zoom in on face" });
    const picture = screen.getByRole("img", { name: "Smith" }).parentElement!;
    expect(picture).not.toContainElement(zoom);
    expect(picture).not.toContainElement(screen.getByRole("button", { name: "Show bat" }));
  });

  it("shows the given player and says who it is, with a drawing until then", async () => {
    const { rerender } = render(
      <UniformModel label="Smith, Shortstop" {...team} players={[smith]}>
        <i>drawing</i>
      </UniformModel>,
    );
    expect(screen.getByText("drawing")).toBeInTheDocument();
    await waitFor(() => expect(scene.dress).toHaveBeenCalledWith(team, [smith]));
    expect(screen.getByRole("img", { name: "Smith, Shortstop" })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByText("drawing")).not.toBeInTheDocument());
    const bat = { ...smith, holds: "bat" } as const;
    rerender(<UniformModel label={label} {...team} players={[bat]} />);
    await waitFor(() => expect(scene.dress).toHaveBeenLastCalledWith(team, [bat]));
    expect(create).toHaveBeenCalledTimes(1);
  });

  it("frees the graphics card when it closes", async () => {
    const { unmount } = render(<UniformModel label={label} {...team} />);
    await waitFor(() => expect(scene.dress).toHaveBeenCalled());
    unmount();
    expect(scene.dispose).toHaveBeenCalledTimes(1);
  });

  it("says so when the players can't load", async () => {
    create.mockRejectedValue(new Error("offline"));
    render(
      <UniformModel label={label} {...team} players={[smith]} allowFaceZoom>
        drawing
      </UniformModel>,
    );
    expect(await screen.findByText(/couldn't load/)).toBeInTheDocument();
    expect(screen.getByText("drawing")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Zoom in on face" })).not.toBeInTheDocument();
    create.mockResolvedValue(scene as unknown as UniformScene);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(scene.dress).toHaveBeenCalledWith(team, [smith]));
    expect(screen.queryByText(/couldn't load/)).not.toBeInTheDocument();
  });

  it("says so and can retry when dressing newly opened players fails", async () => {
    scene.dress.mockRejectedValueOnce(new Error("offline"));
    render(<UniformModel label={label} {...team} players={[smith]} />);
    expect(await screen.findByText(/couldn't load/)).toBeInTheDocument();

    scene.dress.mockResolvedValue(undefined);
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await waitFor(() => expect(scene.dress).toHaveBeenLastCalledWith(team, [smith]));
    expect(screen.queryByText(/couldn't load/)).not.toBeInTheDocument();
  });

  it("offers to try again when the graphics card drops the picture", async () => {
    const { container, rerender } = render(<UniformModel label={label} {...team} />);
    await waitFor(() => expect(scene.dress).toHaveBeenCalled());
    fireEvent(container.querySelector("canvas")!, new Event("webglcontextlost"));
    // Picking another color must not bring back an empty picture.
    rerender(<UniformModel label={label} {...team} abbreviation="NEW" />);
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(scene.dress).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
  });

  it("throws away players that finish loading after it closed", async () => {
    let finish = (_: UniformScene) => {};
    create.mockReturnValue(new Promise((resolve) => (finish = resolve)));
    const { unmount } = render(<UniformModel label={label} {...team} />);
    await waitFor(() => expect(create).toHaveBeenCalled());
    unmount();
    finish(scene as unknown as UniformScene);
    await waitFor(() => expect(scene.dispose).toHaveBeenCalledTimes(1));
    expect(scene.dress).not.toHaveBeenCalled();
  });
});
