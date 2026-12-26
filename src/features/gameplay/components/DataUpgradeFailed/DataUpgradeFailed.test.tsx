import * as React from "react";

import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { deleteRawDatabases } from "@storage/rawIndexedDb";

import DataUpgradeFailed from "./index";

vi.mock("@storage/rawIndexedDb", () => ({
  deleteRawDatabases: vi.fn(),
}));

const reload = vi.fn();
const assign = vi.fn();
const onUpdate = vi.fn();
const getRegistration = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  sessionStorage.clear();
  getRegistration.mockResolvedValue(undefined);
  Object.defineProperty(navigator, "serviceWorker", {
    configurable: true,
    value: { getRegistration },
  });
  vi.stubGlobal("location", { ...window.location, reload, assign });
  render(<DataUpgradeFailed error={{ code: "DM4" }} onUpdate={onUpdate} />);
});

describe("DataUpgradeFailed", () => {
  it("says the data is safe and shows the problem code", () => {
    expect(screen.getByRole("heading")).toHaveTextContent("Your data is safe");
    expect(screen.getByText(/Problem code: DM4/)).toBeInTheDocument();
  });

  it("reloads the page to try again", async () => {
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    expect(onUpdate).not.toHaveBeenCalled();
  });

  it("switches to a newer version of the app when one is waiting", async () => {
    getRegistration.mockResolvedValue({ waiting: {} });
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await vi.waitFor(() => expect(onUpdate).toHaveBeenCalledTimes(1));
    expect(reload).not.toHaveBeenCalled();
  });

  it("keeps upgrade recovery actions without a JSON download control", () => {
    expect(screen.getByRole("button", { name: "Try again" })).toBeInTheDocument();
    expect(screen.getByTestId("erase-data")).toBeInTheDocument();
    expect(screen.queryByTestId("download-data-copy")).not.toBeInTheDocument();
  });

  it("says so when trying again did not help", async () => {
    expect(screen.getByRole("status")).toBeEmptyDOMElement();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await vi.waitFor(() => expect(reload).toHaveBeenCalled());
    cleanup();

    render(<DataUpgradeFailed error={{ code: "DM4" }} onUpdate={onUpdate} />);
    expect(screen.getByRole("status")).toHaveTextContent("still can't be opened");
  });

  it("goes back to the erase button when the player keeps the data", () => {
    fireEvent.click(screen.getByTestId("erase-data"));
    fireEvent.click(screen.getByRole("button", { name: "Keep my data" }));
    expect(screen.getByTestId("erase-data")).toHaveFocus();
  });

  it("erases only after a confirmation, and brings the starter teams back", async () => {
    localStorage.setItem("ballgame:demoSeedDone", "1");
    fireEvent.click(screen.getByTestId("erase-data"));
    expect(deleteRawDatabases).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTestId("confirm-erase-data"));

    await vi.waitFor(() => expect(assign).toHaveBeenCalledWith("/"));
    expect(deleteRawDatabases).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem("ballgame:demoSeedDone")).toBeNull();
  });

  it("stays on the page when erasing fails", async () => {
    vi.mocked(deleteRawDatabases).mockRejectedValueOnce(new Error("blocked"));
    fireEvent.click(screen.getByTestId("erase-data"));
    fireEvent.click(screen.getByTestId("confirm-erase-data"));

    expect(await screen.findByText(/Close other tabs/)).toBeInTheDocument();
    expect(assign).not.toHaveBeenCalled();
  });
});
