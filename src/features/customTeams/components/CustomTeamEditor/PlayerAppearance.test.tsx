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
    render(<PlayerAppearance look={look} onChange={onChange} onSay={vi.fn()} />);
    const index = PLAYER_FACES.findIndex((face) => face.face === look.face);
    fireEvent.click(screen.getByRole("button", { name: "Next face" }));
    expect(onChange).toHaveBeenCalledWith({
      ...look,
      face: PLAYER_FACES[(index + 1) % PLAYER_FACES.length].face,
    });
  });

  it("keeps chosen facial hair when switching to a face with a beard", () => {
    const onChange = vi.fn();
    const bearded = PLAYER_FACES.find((face) => face.bearded)!;
    const index = PLAYER_FACES.indexOf(bearded);
    const clean = PLAYER_FACES[(index + PLAYER_FACES.length - 1) % PLAYER_FACES.length];
    const withBeard = { ...look, face: clean.face, beard: { goatee: 0.5, full: 0, scruff: 0 } };
    render(<PlayerAppearance look={withBeard} onChange={onChange} onSay={vi.fn()} />);
    fireEvent.click(screen.getByRole("button", { name: "Next face" }));
    expect(onChange).toHaveBeenCalledWith({ ...withBeard, face: bearded.face });
  });

  it("hides facial hair controls while preserving saved settings", () => {
    const onChange = vi.fn();
    const face = PLAYER_FACES.find((one) => one.bearded)!.face;
    const savedLook = { ...look, face, beard: { goatee: 0.5, full: 0.7, scruff: 1 } };
    const { rerender } = render(
      <PlayerAppearance look={savedLook} onChange={onChange} onSay={vi.fn()} />,
    );
    expect(screen.getByRole("heading", { name: "Appearance and body" })).toBeVisible();
    expect(screen.getByText(/facial hair that cannot be removed/)).toBeVisible();
    for (const label of ["Goatee", "Full beard", "Scruff"]) {
      expect(screen.queryByLabelText(label)).not.toBeInTheDocument();
    }
    fireEvent.change(screen.getByLabelText("Build"), { target: { value: "0.8" } });
    expect(onChange).toHaveBeenCalledWith({ ...savedLook, bulk: 0.8 });
    rerender(
      <PlayerAppearance
        look={{ ...savedLook, face: PLAYER_FACES.find((one) => !one.bearded)!.face }}
        onChange={onChange}
        onSay={vi.fn()}
      />,
    );
    for (const label of ["Goatee", "Full beard", "Scruff"]) {
      expect(screen.queryByLabelText(label)).not.toBeInTheDocument();
    }
  });

  it("updates height and build without offering weight", () => {
    const onChange = vi.fn();
    const heightLook = { ...look, height: 180.34 };
    render(<PlayerAppearance look={heightLook} onChange={onChange} onSay={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Height (feet)"), { target: { value: "6" } });
    expect(onChange).toHaveBeenCalledWith({
      ...heightLook,
      height: 210.82,
    });
    fireEvent.change(screen.getByLabelText("Height (inches)"), { target: { value: "3" } });
    expect(onChange).toHaveBeenCalledWith({
      ...heightLook,
      height: 190.5,
    });
    fireEvent.change(screen.getByLabelText("Build"), { target: { value: "0.8" } });
    expect(onChange).toHaveBeenLastCalledWith({ ...heightLook, bulk: 0.8 });
    expect(screen.queryByLabelText("Use height in games")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Weight (lb)")).not.toBeInTheDocument();
  });

  it("preserves an existing weight when editing height or build", () => {
    const onChange = vi.fn();
    const heightLook = { ...look, height: 180.34, weightKg: undefined };
    const { rerender } = render(
      <PlayerAppearance look={heightLook} onChange={onChange} onSay={vi.fn()} />,
    );
    fireEvent.change(screen.getByLabelText("Height (feet)"), { target: { value: "6" } });
    const updatedLook = { ...heightLook, height: 210.82 };
    expect(onChange).toHaveBeenLastCalledWith(updatedLook);
    rerender(<PlayerAppearance look={updatedLook} onChange={onChange} onSay={vi.fn()} />);
    const chosenWeightLook = { ...heightLook, weightKg: 90 };
    rerender(<PlayerAppearance look={chosenWeightLook} onChange={onChange} onSay={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Height (feet)"), { target: { value: "6" } });
    expect(onChange).toHaveBeenLastCalledWith({ ...chosenWeightLook, height: 210.82 });
    fireEvent.change(screen.getByLabelText("Build"), { target: { value: "0.8" } });
    expect(onChange).toHaveBeenLastCalledWith({ ...chosenWeightLook, bulk: 0.8 });
  });

  it("allows height to be typed and restores an invalid entry", () => {
    const onChange = vi.fn();
    const onSay = vi.fn();
    render(
      <PlayerAppearance look={{ ...look, height: 182.88 }} onChange={onChange} onSay={onSay} />,
    );
    const inches = screen.getByLabelText("Height (inches)");
    fireEvent.change(inches, { target: { value: "12" } });
    expect(inches).toHaveAttribute("aria-invalid", "true");
    fireEvent.blur(inches);
    expect(inches).toHaveValue(0);
    expect(onSay).toHaveBeenCalledWith(
      "Height must be between 5 feet 3 inches and 7 feet 1 inch. The previous height was kept.",
    );
    expect(onChange).not.toHaveBeenCalled();
  });

  it("lets a height be corrected without silently changing the inches", () => {
    const onChange = vi.fn();
    render(
      <PlayerAppearance look={{ ...look, height: 208.28 }} onChange={onChange} onSay={vi.fn()} />,
    );
    const feet = screen.getByLabelText("Height (feet)");
    const inches = screen.getByLabelText("Height (inches)");
    fireEvent.change(feet, { target: { value: "7" } });
    expect(feet).toHaveAttribute("aria-invalid", "true");
    expect(inches).toHaveValue(10);
    fireEvent.blur(feet, { relatedTarget: inches });
    expect(feet).toHaveValue(7);
    expect(onChange).not.toHaveBeenCalled();
    fireEvent.change(inches, { target: { value: "1" } });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ height: 215 }));
  });

  it("describes complexion changes relative to the selected face", () => {
    const onChange = vi.fn();
    render(<PlayerAppearance look={{ ...look, tint: 0.75 }} onChange={onChange} onSay={vi.fn()} />);
    const complexion = screen.getByLabelText("Complexion adjustment");
    expect(complexion).toHaveAttribute("aria-valuetext", "Darker than original");
    fireEvent.change(complexion, { target: { value: "1.25" } });
    expect(onChange).toHaveBeenCalledWith({ ...look, tint: 1.25 });
  });

  it("uses descriptive words for appearance adjustments", () => {
    const cleanFace = PLAYER_FACES.find((face) => !face.bearded)!;
    const onChange = vi.fn();
    render(
      <PlayerAppearance
        look={{
          ...look,
          face: cleanFace.face,
          bulk: -0.8,
          softness: 0.8,
          beard: { goatee: 0, full: 0.5, scruff: 1 },
        }}
        onChange={onChange}
        onSay={vi.fn()}
      />,
    );
    expect(screen.getByLabelText("Build")).toHaveAttribute("aria-valuetext", "Much slimmer");
    const definition = screen.getByLabelText("Muscle definition");
    expect(definition).toHaveAttribute("aria-valuetext", "Less defined");
    expect(definition).toHaveValue("0");
    fireEvent.change(definition, { target: { value: "0.7" } });
    expect(onChange).toHaveBeenCalledWith(expect.objectContaining({ bulk: -0.8, softness: 0.1 }));
    expect(screen.queryByText(/previously saved weights/i)).not.toBeInTheDocument();
  });

  it("keeps equipment checkboxes together and separate from color fields", () => {
    const onChange = vi.fn();
    render(<PlayerAppearance look={look} onChange={onChange} onSay={vi.fn()} />);
    const socks = screen.getByLabelText("High socks");
    const sleeves = screen.getByLabelText("Long sleeves");
    const shoes = screen.getByLabelText("Shoes");
    expect(socks.closest("label")?.parentElement).toBe(sleeves.closest("label")?.parentElement);
    expect(socks.closest("label")?.parentElement).not.toBe(shoes.closest("label")?.parentElement);
    fireEvent.click(socks);
    expect(onChange).toHaveBeenCalledWith({ ...look, highSocks: !look.highSocks });
  });
});
