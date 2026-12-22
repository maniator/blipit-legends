import * as React from "react";

import {
  DEFAULT_BATTING_STAMINA,
  DEFAULT_PITCHING_STAMINA,
} from "@feat/customTeams/storage/customTeamSanitizers";
import { estimatedFielding } from "@shared/utils/fielding";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import PlayerStatFields from "./PlayerStatFields";
import { HITTER_STAT_CAP, PITCHER_STAT_CAP } from "./statBudget";

const makeHitter = (contact = 30, power = 30, speed = 30) => ({
  id: "p1",
  name: "Test Hitter",
  role: "batter" as const,
  position: "LF",
  handedness: "R" as const,
  contact,
  power,
  speed,
});

const makePitcher = (velocity = 40, control = 40, movement = 40) => ({
  id: "p2",
  name: "Test Pitcher",
  role: "pitcher" as const,
  position: "SP",
  handedness: "R" as const,
  velocity,
  control,
  movement,
});

describe("PlayerStatFields", () => {
  it("renders hitter sliders for contact, power, speed", () => {
    render(<PlayerStatFields player={makeHitter()} onChange={vi.fn()} />);
    expect(screen.getByLabelText(/contact/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/power/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/speed/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/velocity/i)).not.toBeInTheDocument();
  });

  it("renders pitcher sliders for velocity, control, movement", () => {
    render(<PlayerStatFields player={makePitcher()} onChange={vi.fn()} />);
    expect(screen.getByLabelText(/velocity/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/control/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/movement/i)).toBeInTheDocument();
    expect(screen.queryByLabelText(/contact/i)).not.toBeInTheDocument();
  });

  it("shows hitter total and cap in counter when under cap", () => {
    render(
      <PlayerStatFields player={{ ...makeHitter(30, 30, 30), fielding: 60 }} onChange={vi.fn()} />,
    );
    expect(screen.getByText(`Total: 120 / ${HITTER_STAT_CAP}`)).toBeInTheDocument();
  });

  it("shows hitter over-cap warning when over cap", () => {
    render(
      <PlayerStatFields player={{ ...makeHitter(60, 60, 60), fielding: 60 }} onChange={vi.fn()} />,
    );
    expect(screen.getByText(`⚠ 210 / ${HITTER_STAT_CAP} — 30 over cap`)).toBeInTheDocument();
  });

  it("shows pitcher total and cap in counter when under cap", () => {
    render(<PlayerStatFields player={makePitcher(40, 40, 40)} onChange={vi.fn()} />);
    expect(screen.getByText(`Total: 120 / ${PITCHER_STAT_CAP}`)).toBeInTheDocument();
  });

  it("shows pitcher over-cap warning when over cap", () => {
    render(<PlayerStatFields player={makePitcher(60, 60, 60)} onChange={vi.fn()} />);
    // 180 total, 20 over PITCHER_STAT_CAP (160)
    expect(screen.getByText(`⚠ 180 / ${PITCHER_STAT_CAP} — 20 over cap`)).toBeInTheDocument();
  });

  it("calls onChange with updated stat key when slider changes", () => {
    const onChange = vi.fn();
    render(<PlayerStatFields player={makeHitter(30, 30, 30)} onChange={onChange} />);
    const contactSlider = screen.getByLabelText(/contact/i);
    fireEvent.change(contactSlider, { target: { value: "50" } });
    expect(onChange).toHaveBeenCalledWith({ contact: 50 });
  });

  it("shows 0 remaining when hitter is exactly at cap", () => {
    render(
      <PlayerStatFields player={{ ...makeHitter(50, 50, 50), fielding: 60 }} onChange={vi.fn()} />,
    );
    expect(screen.getByText(`Total: 180 / ${HITTER_STAT_CAP}`)).toBeInTheDocument();
  });

  it("shows 0 remaining when pitcher is exactly at cap", () => {
    render(<PlayerStatFields player={makePitcher(53, 53, 54)} onChange={vi.fn()} />);
    expect(screen.getByText(`Total: 160 / ${PITCHER_STAT_CAP}`)).toBeInTheDocument();
  });

  describe("isExistingPlayer=true (stats locked after creation)", () => {
    it("renders sliders as disabled", () => {
      render(
        <PlayerStatFields
          player={makeHitter(40, 40, 40)}
          isExistingPlayer={true}
          onChange={vi.fn()}
        />,
      );
      expect(screen.getByLabelText(/contact/i)).toBeDisabled();
      expect(screen.getByLabelText(/power/i)).toBeDisabled();
      expect(screen.getByLabelText(/speed/i)).toBeDisabled();
    });

    it("shows locked hint", () => {
      render(
        <PlayerStatFields
          player={makeHitter(40, 40, 40)}
          isExistingPlayer={true}
          onChange={vi.fn()}
        />,
      );
      expect(screen.getByText(/stats are locked after creation/i)).toBeInTheDocument();
    });

    it("does not show over-cap warning even when over cap", () => {
      render(
        <PlayerStatFields
          player={makeHitter(60, 60, 60)}
          isExistingPlayer={true}
          onChange={vi.fn()}
        />,
      );
      expect(screen.queryByText(/over cap/i)).not.toBeInTheDocument();
    });

    it("does not call onChange when slider is changed (disabled)", () => {
      const onChange = vi.fn();
      render(
        <PlayerStatFields
          player={makeHitter(30, 30, 30)}
          isExistingPlayer={true}
          onChange={onChange}
        />,
      );
      const contactSlider = screen.getByLabelText(/contact/i);
      fireEvent.change(contactSlider, { target: { value: "99" } });
      expect(onChange).not.toHaveBeenCalled();
    });

    it("stamina slider stays enabled while core stats are locked (two-tier model)", () => {
      const onChange = vi.fn();
      render(
        <PlayerStatFields
          player={makeHitter(40, 40, 40)}
          isExistingPlayer={true}
          onChange={onChange}
        />,
      );
      expect(screen.getByLabelText(/contact/i)).toBeDisabled();
      expect(screen.getByLabelText(/power/i)).toBeDisabled();
      expect(screen.getByLabelText(/speed/i)).toBeDisabled();
      const staminaSlider = screen.getByLabelText(/^stamina$/i);
      expect(staminaSlider).not.toBeDisabled();
      fireEvent.change(staminaSlider, { target: { value: "70" } });
      expect(onChange).toHaveBeenCalledWith({ stamina: 70 });
    });
  });
});

describe("PlayerStatFields — stamina sliders", () => {
  it("renders Stamina slider for hitters with default value when stamina is absent", () => {
    render(<PlayerStatFields player={makeHitter()} onChange={vi.fn()} />);
    const slider = screen.getByLabelText(/^stamina$/i);
    expect(slider).toBeInTheDocument();
    expect(slider).toHaveValue(String(DEFAULT_BATTING_STAMINA));
  });

  it("renders Stamina slider for pitchers with default value when stamina is absent", () => {
    render(<PlayerStatFields player={makePitcher()} onChange={vi.fn()} />);
    const slider = screen.getByLabelText(/^stamina$/i);
    expect(slider).toBeInTheDocument();
    expect(slider).toHaveValue(String(DEFAULT_PITCHING_STAMINA));
  });

  it("renders exactly one Stamina slider for hitters", () => {
    render(<PlayerStatFields player={makeHitter()} onChange={vi.fn()} />);
    expect(screen.getAllByLabelText(/^stamina$/i)).toHaveLength(1);
  });

  it("renders exactly one Stamina slider for pitchers", () => {
    render(<PlayerStatFields player={makePitcher()} onChange={vi.fn()} />);
    expect(screen.getAllByLabelText(/^stamina$/i)).toHaveLength(1);
  });

  it("reflects explicit stamina value on hitter slider", () => {
    render(<PlayerStatFields player={{ ...makeHitter(), stamina: 80 }} onChange={vi.fn()} />);
    expect(screen.getByLabelText(/^stamina$/i)).toHaveValue("80");
  });

  it("reflects explicit stamina value on pitcher slider", () => {
    render(<PlayerStatFields player={{ ...makePitcher(), stamina: 90 }} onChange={vi.fn()} />);
    expect(screen.getByLabelText(/^stamina$/i)).toHaveValue("90");
  });

  it("calls onChange with stamina patch when hitter stamina slider changes", () => {
    const onChange = vi.fn();
    render(<PlayerStatFields player={makeHitter()} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText(/^stamina$/i), { target: { value: "75" } });
    expect(onChange).toHaveBeenCalledWith({ stamina: 75 });
  });

  it("calls onChange with stamina patch when pitcher stamina slider changes", () => {
    const onChange = vi.fn();
    render(<PlayerStatFields player={makePitcher()} onChange={onChange} />);
    fireEvent.change(screen.getByLabelText(/^stamina$/i), { target: { value: "85" } });
    expect(onChange).toHaveBeenCalledWith({ stamina: 85 });
  });

  it("stamina slider is enabled for existing hitter and calls onChange", () => {
    const onChange = vi.fn();
    render(<PlayerStatFields player={makeHitter()} isExistingPlayer={true} onChange={onChange} />);
    const slider = screen.getByLabelText(/^stamina$/i);
    expect(slider).not.toBeDisabled();
    fireEvent.change(slider, { target: { value: "75" } });
    expect(onChange).toHaveBeenCalledWith({ stamina: 75 });
  });

  it("stamina slider is enabled for existing pitcher and calls onChange", () => {
    const onChange = vi.fn();
    render(<PlayerStatFields player={makePitcher()} isExistingPlayer={true} onChange={onChange} />);
    const slider = screen.getByLabelText(/^stamina$/i);
    expect(slider).not.toBeDisabled();
    fireEvent.change(slider, { target: { value: "85" } });
    expect(onChange).toHaveBeenCalledWith({ stamina: 85 });
  });
});

describe("PlayerStatFields — fielding", () => {
  it("shows the estimate until the slider moves, then saves the number", () => {
    const onChange = vi.fn();
    const player = makeHitter();
    render(<PlayerStatFields player={player} onChange={onChange} />);
    const slider = screen.getByRole("slider", { name: /fielding/i }) as HTMLInputElement;
    expect(Number(slider.value)).toBe(estimatedFielding(player.id));
    expect(screen.getByText(/estimated for this player/i)).toBeInTheDocument();
    fireEvent.change(slider, { target: { value: "75" } });
    expect(onChange).toHaveBeenCalledWith({ fielding: 75 });
  });

  it("stays adjustable when core stats are locked, and claims nothing about who set it", () => {
    const onChange = vi.fn();
    render(
      <PlayerStatFields
        player={{ ...makePitcher(), fielding: 80 }}
        onChange={onChange}
        isExistingPlayer
      />,
    );
    expect(screen.getByRole("slider", { name: /fielding/i })).not.toBeDisabled();
    expect(screen.queryByText(/estimated for this player|set by you/i)).not.toBeInTheDocument();
    expect(screen.getByText(/not at all for a DH/i)).toBeInTheDocument();
  });

  it("costs a hitter one point of the cap for every two", () => {
    render(<PlayerStatFields player={{ ...makeHitter(), fielding: 100 }} onChange={vi.fn()} />);
    expect(screen.getByText(/total: 140 \/ 180/i)).toBeInTheDocument();
  });

  it("lets a hitter keep a good glove they came with, and says so", () => {
    const player = { ...makeHitter(50, 50, 50), fielding: 80, givenFielding: 80 };
    const { rerender } = render(<PlayerStatFields player={player} onChange={vi.fn()} />);
    expect(screen.getByText(/total: 190 \/ 180\. that's allowed/i)).toBeInTheDocument();

    rerender(
      <PlayerStatFields player={{ ...player, fielding: 90 }} isExistingPlayer onChange={vi.fn()} />,
    );
    expect(
      screen.getByText(/195 \/ 180 — 15 over cap\. Fielding can go up to 80\./i),
    ).toBeInTheDocument();
    expect(screen.getByRole("slider", { name: /fielding/i })).toHaveAccessibleDescription(
      /15 over cap/i,
    );
  });

  it("warns before a good glove is lost, and only when it couldn't be put back", () => {
    const player = { ...makeHitter(50, 50, 50), fielding: 70, givenFielding: 80 };
    const { rerender } = render(<PlayerStatFields player={player} onChange={vi.fn()} />);
    expect(screen.getByText(/started with 80\..*can't go back/i)).toBeInTheDocument();

    rerender(<PlayerStatFields player={{ ...player, fielding: 80 }} onChange={vi.fn()} />);
    expect(screen.queryByText(/can't go back/i)).not.toBeInTheDocument();
    rerender(<PlayerStatFields player={{ ...player, power: 30 }} onChange={vi.fn()} />);
    expect(screen.queryByText(/can't go back/i)).not.toBeInTheDocument();
  });

  it("costs a pitcher nothing", () => {
    render(<PlayerStatFields player={{ ...makePitcher(), fielding: 100 }} onChange={vi.fn()} />);
    expect(screen.getByText(/total: 120 \/ 160/i)).toBeInTheDocument();
  });
});
