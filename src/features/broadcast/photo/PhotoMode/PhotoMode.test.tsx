import * as React from "react";

import type { PhotoControls } from "@feat/broadcast/components/props";
import { scorebugView } from "@feat/broadcast/components/scorebugView";
import { theme } from "@shared/theme";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeMatchupState } from "@test/helpers/broadcast";

import { drawScoreTag } from "../scoreTag";
import PhotoMode from ".";

vi.mock("../scoreTag", () => ({ drawScoreTag: vi.fn() }));

const look = (abbreviation: string) => ({
  primary: "#0b5fa5",
  secondary: "#ffffff",
  home: false,
  abbreviation,
});
const context = {} as CanvasRenderingContext2D;

const setup = (take?: PhotoControls["take"]) => {
  const picture = document.createElement("canvas");
  picture.toBlob = (done) => done(new Blob(["x"], { type: "image/jpeg" }));
  let fov = 30;
  const photo: PhotoControls = {
    open: true,
    onOpenChange: vi.fn(),
    take: vi.fn(take ?? (() => picture)),
    lens: () => fov,
    onLensChange: vi.fn((next: number) => {
      fov = next;
    }),
  };
  const onClose = vi.fn();
  const onResetView = vi.fn();
  const view = render(
    <ThemeProvider theme={theme}>
      <PhotoMode
        photo={photo}
        view={scorebugView(makeMatchupState())}
        teams={[look("HBK"), look("MSA")]}
        teamNames={["Harbor Kites", "Mesa Foxes"]}
        onResetView={onResetView}
        onClose={onClose}
      />
    </ThemeProvider>,
  );
  const paintedOn = () =>
    vi.mocked(drawScoreTag).mock.calls.filter(([, size]) => size === picture).length;
  return { photo, onClose, onResetView, paintedOn, view };
};

const press = (name: string) => fireEvent.click(screen.getByRole("button", { name }));

beforeEach(() => {
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      disconnect() {}
    },
  );
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(context as never);
  URL.createObjectURL = vi.fn(() => "blob:photo");
  URL.revokeObjectURL = vi.fn();
  vi.mocked(drawScoreTag).mockClear();
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("PhotoMode", () => {
  it("takes a picture with the score in it and offers it for saving", async () => {
    const { paintedOn } = setup();
    expect(screen.getByRole("button", { name: "Take photo" })).toHaveFocus();
    press("Take photo");
    const save = await screen.findByRole("link", { name: "Save" });
    expect(save).toHaveAttribute("href", "blob:photo");
    expect(save.getAttribute("download")).toMatch(/^harbor-kites-at-mesa-foxes-.*\.jpg$/);
    expect(save).toHaveFocus();
    expect(paintedOn()).toBe(1);
    // Nothing to share with in this browser.
    expect(screen.queryByRole("button", { name: "Share" })).toBeNull();
  });

  it("leaves the score out when asked to", async () => {
    const { paintedOn } = setup();
    fireEvent.click(screen.getByRole("checkbox", { name: "Score" }));
    expect(screen.queryByTestId("photo-score")).toBeNull();
    press("Take photo");
    await screen.findByRole("link", { name: "Save" });
    expect(paintedOn()).toBe(0);
  });

  it("steps back one screen at a time with Escape and forgets the old picture", async () => {
    const { onClose } = setup();
    press("Take photo");
    await screen.findByRole("link", { name: "Save" });
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.getByTestId("photo-mode")).toBeInTheDocument();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith("blob:photo");
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: "Escape" });
    expect(onClose).toHaveBeenCalled();
  });

  it("says so when the picture could not be taken, and can try again", async () => {
    setup(() => {
      throw new Error("out of memory");
    });
    press("Take photo");
    expect(await screen.findByText(/did not work/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("button", { name: "Take photo" })).toBeEnabled());
  });

  it("turns the lens and follows it when the view is reset", async () => {
    const { photo, onResetView } = setup();
    const slider = screen.getByRole("slider", { name: "Zoom" });
    fireEvent.change(slider, { target: { value: "0" } });
    expect(photo.onLensChange).toHaveBeenCalledWith(75);
    photo.onLensChange(20);
    await waitFor(() => expect(Number((slider as HTMLInputElement).value)).toBeGreaterThan(20));
    press("Reset view");
    expect(onResetView).toHaveBeenCalled();
  });
});
