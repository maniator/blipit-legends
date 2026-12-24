import * as React from "react";

import { PLAYER_FACES, playerLooks } from "@blipit/league";
import { defaultPlayerWeightLb, KG_PER_POUND } from "@shared/utils/playerMeasurements";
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

  it("updates measurements in feet, inches and pounds without opt-in switches", () => {
    const onChange = vi.fn();
    const heightLook = { ...look, height: 180.34 };
    render(<PlayerAppearance look={heightLook} onChange={onChange} onSay={vi.fn()} />);
    fireEvent.change(screen.getByLabelText("Height (feet)"), { target: { value: "6" } });
    expect(onChange).toHaveBeenCalledWith({
      ...heightLook,
      height: 210.82,
      weightKg: defaultPlayerWeightLb(heightLook.height) * KG_PER_POUND,
    });
    fireEvent.change(screen.getByLabelText("Height (inches)"), { target: { value: "3" } });
    expect(onChange).toHaveBeenCalledWith({
      ...heightLook,
      height: 160.02,
      weightKg: defaultPlayerWeightLb(heightLook.height) * KG_PER_POUND,
    });
    fireEvent.change(screen.getByLabelText("Weight (lb)"), { target: { value: "200" } });
    expect(onChange).toHaveBeenLastCalledWith({ ...heightLook, weightKg: 200 * 0.45359237 });
    expect(screen.queryByLabelText("Use height in games")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Set weight")).not.toBeInTheDocument();
  });

  it("reports an invalid weight and keeps the previous value", () => {
    const onChange = vi.fn();
    const onSay = vi.fn();
    render(<PlayerAppearance look={look} onChange={onChange} onSay={onSay} />);
    const weight = screen.getByLabelText("Weight (lb)");
    fireEvent.change(weight, { target: { value: "20" } });
    expect(weight).toHaveAttribute("aria-invalid", "true");
    fireEvent.blur(weight);
    expect(weight).toHaveValue(defaultPlayerWeightLb(look.height));
    expect(onSay).toHaveBeenCalledWith(expect.stringContaining("previous weight was kept"));
    expect(onChange).not.toHaveBeenCalled();
  });

  it("describes complexion changes relative to the selected face", () => {
    const onChange = vi.fn();
    render(<PlayerAppearance look={{ ...look, tint: 0.75 }} onChange={onChange} onSay={vi.fn()} />);
    const complexion = screen.getByLabelText("Complexion adjustment");
    expect(complexion).toHaveAttribute("aria-valuetext", "25% darker than original");
    fireEvent.change(complexion, { target: { value: "1.25" } });
    expect(onChange).toHaveBeenCalledWith({ ...look, tint: 1.25 });
  });

  it("updates one beard setting while retaining the others", () => {
    const onChange = vi.fn();
    const cleanFace = PLAYER_FACES.find((face) => !face.bearded)!;
    render(
      <PlayerAppearance
        look={{ ...look, face: cleanFace.face }}
        onChange={onChange}
        onSay={vi.fn()}
      />,
    );
    fireEvent.change(screen.getByLabelText("Scruff"), { target: { value: "0.5" } });
    expect(onChange).toHaveBeenCalledWith({
      ...look,
      face: cleanFace.face,
      beard: { ...look.beard, scruff: 0.5 },
    });
  });
});
