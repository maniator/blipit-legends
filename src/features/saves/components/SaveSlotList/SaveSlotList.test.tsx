import * as React from "react";

import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@storage/saveIO", () => ({
  formatSaveDate: vi.fn(() => "Jan 1, 2025"),
}));

import { makeSaveDoc } from "@test/helpers/saves";
import { expectPseudoInset } from "@test/testHelpers";

import SaveSlotList from "./index";

const defaultProps = {
  saves: [makeSaveDoc()],
  onLoad: vi.fn(),
  onDelete: vi.fn(),
};

describe("SaveSlotList", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders save slot items", () => {
    render(<SaveSlotList {...defaultProps} />);
    expect(screen.getByText("Test Save")).toBeInTheDocument();
  });

  it("shows the seed of each save", () => {
    const save = { ...makeSaveDoc(), seed: "abc123" };
    render(<SaveSlotList {...defaultProps} saves={[save]} />);
    expect(screen.getByTestId("slot-seed")).toHaveTextContent("Seed: abc123");
  });

  it("shows a delete button for each save", () => {
    render(<SaveSlotList {...defaultProps} />);
    expect(screen.getByTestId("delete-save-button")).toBeInTheDocument();
  });

  it("keeps local load and delete actions without a JSON export action", () => {
    render(<SaveSlotList {...defaultProps} />);
    expect(screen.getByTestId("load-save-button")).toBeInTheDocument();
    expect(screen.getByTestId("delete-save-button")).toBeInTheDocument();
    expect(screen.queryByTestId("export-save-button")).not.toBeInTheDocument();
  });

  it("deletes a save only after its question, which names it, is answered", () => {
    const onDelete = vi.fn();
    render(<SaveSlotList {...defaultProps} onDelete={onDelete} />);
    fireEvent.click(screen.getByTestId("delete-save-button"));
    expect(screen.getByRole("alertdialog")).toHaveTextContent("Test Save");
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Delete" }));
    expect(onDelete).toHaveBeenCalledExactlyOnceWith("save_1");
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("keeps the save after Cancel", () => {
    const onDelete = vi.fn();
    render(<SaveSlotList {...defaultProps} onDelete={onDelete} />);
    fireEvent.click(screen.getByTestId("delete-save-button"));
    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(screen.queryByRole("alertdialog")).toBeNull();
    expect(onDelete).not.toHaveBeenCalled();
  });

  it("uses pseudo-element hit expansion on save action buttons", () => {
    render(<SaveSlotList {...defaultProps} />);
    expectPseudoInset(screen.getByTestId("load-save-button"), 6);
    expectPseudoInset(screen.getByTestId("delete-save-button"), 6);
  });
});
