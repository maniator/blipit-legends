import * as React from "react";

import { PLAYER_FACES, playerLooks } from "@blipit/league";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import { PlayerAppearance } from "./PlayerAppearance";

const look = playerLooks("ct_a", {
  hitters: [{ id: "p1", position: "SS" }],
  pitchers: [],
}).get("p1")!;

describe("PlayerAppearance", () => {
  it("changes a face without losing the rest of the player's look", () => {
    const onChange = vi.fn();
    render(<PlayerAppearance look={look} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("Face"), {
      target: { value: PLAYER_FACES[1].face },
    });
    expect(onChange).toHaveBeenCalledWith({ ...look, face: PLAYER_FACES[1].face });
  });

  it("updates measurements and can clear an explicitly chosen weight", () => {
    const onChange = vi.fn();
    const { rerender } = render(<PlayerAppearance look={look} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("Height (cm)"), { target: { value: "190" } });
    expect(onChange).toHaveBeenCalledWith({ ...look, height: 190, heightForGame: true });
    fireEvent.click(screen.getByLabelText("Use height in games"));
    expect(onChange).toHaveBeenLastCalledWith({ ...look, heightForGame: true });
    fireEvent.click(screen.getByLabelText("Set weight"));
    expect(onChange).toHaveBeenLastCalledWith({ ...look, weightKg: 85 });
    rerender(<PlayerAppearance look={{ ...look, weightKg: 85 }} onChange={onChange} />);
    fireEvent.click(screen.getByLabelText("Set weight"));
    expect(onChange).toHaveBeenLastCalledWith(look);
  });

  it("updates one beard setting while retaining the others", () => {
    const onChange = vi.fn();
    const cleanFace = PLAYER_FACES.find((face) => !face.bearded)!;
    render(<PlayerAppearance look={{ ...look, face: cleanFace.face }} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("Scruff"), { target: { value: "0.5" } });
    expect(onChange).toHaveBeenCalledWith({
      ...look,
      face: cleanFace.face,
      beard: { ...look.beard, scruff: 0.5 },
    });
  });
});
