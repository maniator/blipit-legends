import * as React from "react";

import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import UpdateBanner, { updateInWords } from "./index";

const release = (...notes: string[]) => ({
  version: "99.0.0",
  sha: "abc1234",
  releases: [{ version: "99.0.0", notes }],
});
const actions = { onLater: vi.fn(), onUpdate: vi.fn() };

describe("UpdateBanner", () => {
  it("names the version and three things that are new, and links to the rest", () => {
    const news = release("New bats.", "New hats.", "New gloves.", "A fix.");
    render(<UpdateBanner release={news} {...actions} />);
    expect(screen.getByText("Version 99.0.0 is ready")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "New bats.",
      "New hats.",
      "New gloves.",
    ]);
    expect(screen.getByRole("link", { name: /and more/i })).toHaveAttribute(
      "href",
      "/help/whats-new/",
    );
    expect(updateInWords(news)).toBe("Version 99.0.0 is ready. New bats. New hats. New gloves.");
  });

  it("opens without news when it can't be loaded", () => {
    render(<UpdateBanner release={null} {...actions} />);
    expect(screen.getByText("A new version is ready")).toBeInTheDocument();
    expect(screen.queryByRole("list")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "All changes" })).toBeInTheDocument();
  });

  it("says what an update does to the game on screen", () => {
    const { rerender } = render(<UpdateBanner release={null} moment="break" {...actions} />);
    expect(screen.getByText(/goes on from the same pitch/)).toBeInTheDocument();
    rerender(<UpdateBanner release={null} moment="over" {...actions} />);
    expect(screen.getByText(/finished and saved/)).toBeInTheDocument();
    rerender(<UpdateBanner release={null} {...actions} />);
    expect(screen.getByText("You can also update later.")).toBeInTheDocument();
  });

  it("makes room on the page while it is open", () => {
    const room = () => document.documentElement.style.getPropertyValue("--update-notice-height");
    const { unmount } = render(<UpdateBanner release={null} {...actions} />);
    expect(room()).toMatch(/px$/);
    unmount();
    expect(room()).toBe("");
  });
});
