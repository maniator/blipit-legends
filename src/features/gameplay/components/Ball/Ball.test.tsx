import * as React from "react";

import type { ContextValue } from "@feat/gameplay/context/index";
import { GameContext, GameProviderWrapper, useGameContext } from "@feat/gameplay/context/index";
import { Hit } from "@shared/constants/hitTypes";
import { act, render } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { makeContextValue, makeState } from "@test/testHelpers";

import Ball from ".";

const renderWithContext = (ui: React.ReactElement, ctx: ContextValue = makeContextValue()) =>
  render(<GameContext.Provider value={ctx}>{ui}</GameContext.Provider>);

describe("Ball", () => {
  it("renders without crashing (no hit)", () => {
    const { container } = renderWithContext(
      <Ball />,
      makeContextValue({ hitType: undefined, pitchKey: 0 }),
    );
    expect(container.firstChild).not.toBeNull();
  });

  it("renders with a single hit type", () => {
    const { container } = renderWithContext(
      <Ball />,
      makeContextValue({ hitType: Hit.Single, pitchKey: 1 }),
    );
    expect(container.firstChild).not.toBeNull();
  });

  it("renders with a homerun hit type", () => {
    const { container } = renderWithContext(
      <Ball />,
      makeContextValue({ hitType: Hit.Homerun, pitchKey: 2 }),
    );
    expect(container.firstChild).not.toBeNull();
  });

  it("renders with a walk (isHit should be false for Walk)", () => {
    const { container } = renderWithContext(
      <Ball />,
      makeContextValue({ hitType: Hit.Walk, pitchKey: 3 }),
    );
    expect(container.firstChild).not.toBeNull();
  });
  it("only animates new physical events, not restored or remounted pitches", () => {
    let context!: ContextValue;
    const Probe = ({ show }: { show: boolean }) => {
      context = useGameContext();
      return show ? <Ball /> : null;
    };
    const page = (show: boolean) => (
      <GameProviderWrapper>
        <Probe show={show} />
      </GameProviderWrapper>
    );
    const { container, rerender } = render(page(true));
    const ball = () => container.querySelector("[data-animation-active]");
    expect(ball()).toHaveAttribute("data-animation-active", "false");
    act(() => context.dispatch({ type: "wait", payload: { pitchType: "fastball" } }));
    expect(ball()).toHaveAttribute("data-animation-active", "true");
    rerender(page(false));
    rerender(page(true));
    expect(ball()).toHaveAttribute("data-animation-active", "false");
    act(() => context.dispatch({ type: "restore_game", payload: makeState({ pitchKey: 15 }) }));
    expect(ball()).toHaveAttribute("data-animation-active", "false");
    act(() => context.dispatch({ type: "wait", payload: { pitchType: "fastball" } }));
    expect(ball()).toHaveAttribute("data-animation-active", "true");
  });
});
