import * as React from "react";

import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import UpdateBanner from "./index";

describe("UpdateBanner", () => {
  const onDismiss = vi.fn();
  const onReload = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders the update warning message", () => {
    render(<UpdateBanner onDismiss={onDismiss} onReload={onReload} />);
    expect(screen.getByTestId("update-banner")).toBeInTheDocument();
    expect(
      screen.getByText(/new version of BlipIt Baseball Legends is available/i),
    ).toBeInTheDocument();
    expect(screen.getByText(/unexpected game behavior/i)).toBeInTheDocument();
  });

  it("says what is new when the release tells", async () => {
    const notes = ["New bats.", "New hats.", "New gloves.", "A fix."];
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => Response.json({ version: "1.2.0", sha: "abc1234", notes })),
    );
    render(<UpdateBanner moment="over" onDismiss={onDismiss} onReload={onReload} />);
    expect(await screen.findByText("BlipIt 1.2.0 is here.")).toBeInTheDocument();
    expect(screen.getAllByRole("listitem").map((item) => item.textContent)).toEqual(
      notes.slice(0, 3),
    );
    expect(screen.getByText(/finished and saved/)).toBeInTheDocument();
    expect(screen.queryByText(/unexpected game behavior/)).not.toBeInTheDocument();
    vi.unstubAllGlobals();
  });

  it("has role=alert for screen-reader accessibility", () => {
    render(<UpdateBanner onDismiss={onDismiss} onReload={onReload} />);
    expect(screen.getByRole("alert")).toBeInTheDocument();
  });

  it("keeps its symbols out of what a screen reader says", () => {
    render(<UpdateBanner onDismiss={onDismiss} onReload={onReload} />);
    for (const symbol of screen.getByRole("alert").querySelectorAll("[aria-hidden]")) {
      symbol.remove();
    }
    expect(screen.getByRole("alert").textContent).not.toMatch(/\p{Extended_Pictographic}/u);
  });

  it("calls onReload when the Reload button is clicked", () => {
    render(<UpdateBanner onDismiss={onDismiss} onReload={onReload} />);
    fireEvent.click(screen.getByRole("button", { name: /reload app/i }));
    expect(onReload).toHaveBeenCalledOnce();
  });

  it("calls onDismiss when the dismiss button is clicked", () => {
    render(<UpdateBanner onDismiss={onDismiss} onReload={onReload} />);
    fireEvent.click(screen.getByRole("button", { name: /dismiss update notice/i }));
    expect(onDismiss).toHaveBeenCalledOnce();
  });

  it("does not call onReload when dismiss is clicked", () => {
    render(<UpdateBanner onDismiss={onDismiss} onReload={onReload} />);
    fireEvent.click(screen.getByRole("button", { name: /dismiss update notice/i }));
    expect(onReload).not.toHaveBeenCalled();
  });

  it("does not call onDismiss when reload is clicked", () => {
    render(<UpdateBanner onDismiss={onDismiss} onReload={onReload} />);
    fireEvent.click(screen.getByRole("button", { name: /reload app/i }));
    expect(onDismiss).not.toHaveBeenCalled();
  });
});
