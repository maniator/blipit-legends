import * as React from "react";

import { DecisionType } from "@feat/gameplay/context/index";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";

import DecisionButtons from "./DecisionButtons";

const noop = () => {};

describe("DecisionButtons", () => {
  // ---------------------------------------------------------------------------
  // steal
  // ---------------------------------------------------------------------------
  describe("steal", () => {
    const decision: DecisionType = { kind: "steal", base: 0, successPct: 75 };

    it("renders prompt, odds, Yes and Skip buttons for steal from 1st", () => {
      render(
        <DecisionButtons
          pendingDecision={decision}
          strategy="balanced"
          onSkip={noop}
          onDispatch={noop}
        />,
      );
      expect(screen.getByText(/steal attempt from 1st base/i)).toBeTruthy();
      expect(screen.getByText(/est\. success: 75%/i)).toBeTruthy();
      expect(screen.getByRole("button", { name: /yes, steal!/i })).toBeTruthy();
      expect(screen.getByRole("button", { name: /skip/i })).toBeTruthy();
    });

    it("renders 2nd base label for steal from base 1", () => {
      const d: DecisionType = { kind: "steal", base: 1, successPct: 80 };
      render(
        <DecisionButtons pendingDecision={d} strategy="balanced" onSkip={noop} onDispatch={noop} />,
      );
      expect(screen.getByText(/steal attempt from 2nd base/i)).toBeTruthy();
    });

    it("calls onDispatch with steal_attempt on Yes click", async () => {
      const onDispatch = vi.fn();
      render(
        <DecisionButtons
          pendingDecision={decision}
          strategy="balanced"
          onSkip={noop}
          onDispatch={onDispatch}
        />,
      );
      await userEvent.click(screen.getByRole("button", { name: /yes, steal!/i }));
      expect(onDispatch).toHaveBeenCalledWith({
        type: "steal_attempt",
        payload: { base: 0, successPct: 75 },
      });
    });

    it("calls onSkip on Skip click", async () => {
      const onSkip = vi.fn();
      render(
        <DecisionButtons
          pendingDecision={decision}
          strategy="balanced"
          onSkip={onSkip}
          onDispatch={noop}
        />,
      );
      await userEvent.click(screen.getByRole("button", { name: /skip/i }));
      expect(onSkip).toHaveBeenCalledOnce();
    });
  });

  // ---------------------------------------------------------------------------
  // bunt
  // ---------------------------------------------------------------------------
  describe("bunt", () => {
    const decision: DecisionType = { kind: "bunt" };

    it("renders prompt, Yes and Skip buttons", () => {
      render(
        <DecisionButtons
          pendingDecision={decision}
          strategy="contact"
          onSkip={noop}
          onDispatch={noop}
        />,
      );
      expect(screen.getByText(/sacrifice bunt\?/i)).toBeTruthy();
      expect(screen.getByRole("button", { name: /yes, bunt!/i })).toBeTruthy();
      expect(screen.getByRole("button", { name: /skip/i })).toBeTruthy();
    });

    it("calls onDispatch with bunt_attempt and strategy on Yes click", async () => {
      const onDispatch = vi.fn();
      render(
        <DecisionButtons
          pendingDecision={decision}
          strategy="contact"
          onSkip={noop}
          onDispatch={onDispatch}
        />,
      );
      await userEvent.click(screen.getByRole("button", { name: /yes, bunt!/i }));
      expect(onDispatch).toHaveBeenCalledWith({
        type: "bunt_attempt",
        payload: { strategy: "contact" },
      });
    });
  });

  // ---------------------------------------------------------------------------
  // count30
  // ---------------------------------------------------------------------------
  describe("count30", () => {
    const decision: DecisionType = { kind: "count30" };

    it("renders Take and Swing away buttons", () => {
      render(
        <DecisionButtons
          pendingDecision={decision}
          strategy="patient"
          onSkip={noop}
          onDispatch={noop}
        />,
      );
      expect(screen.getByText(/count is 3-0/i)).toBeTruthy();
      expect(screen.getByRole("button", { name: /take/i })).toBeTruthy();
      expect(screen.getByRole("button", { name: /swing away/i })).toBeTruthy();
      expect(screen.getByRole("button", { name: /skip/i })).toBeTruthy();
    });

    it("calls onDispatch with take modifier on Take click", async () => {
      const onDispatch = vi.fn();
      render(
        <DecisionButtons
          pendingDecision={decision}
          strategy="patient"
          onSkip={noop}
          onDispatch={onDispatch}
        />,
      );
      await userEvent.click(screen.getByRole("button", { name: /take/i }));
      expect(onDispatch).toHaveBeenCalledWith({
        type: "set_one_pitch_modifier",
        payload: "take",
      });
    });

    it("calls onDispatch with swing modifier on Swing away click", async () => {
      const onDispatch = vi.fn();
      render(
        <DecisionButtons
          pendingDecision={decision}
          strategy="patient"
          onSkip={noop}
          onDispatch={onDispatch}
        />,
      );
      await userEvent.click(screen.getByRole("button", { name: /swing away/i }));
      expect(onDispatch).toHaveBeenCalledWith({
        type: "set_one_pitch_modifier",
        payload: "swing",
      });
    });
  });

  // ---------------------------------------------------------------------------
  // count02
  // ---------------------------------------------------------------------------
  describe("count02", () => {
    const decision: DecisionType = { kind: "count02" };

    it("renders Protect and Normal swing buttons", () => {
      render(
        <DecisionButtons
          pendingDecision={decision}
          strategy="balanced"
          onSkip={noop}
          onDispatch={noop}
        />,
      );
      expect(screen.getByText(/count is 0-2/i)).toBeTruthy();
      expect(screen.getByRole("button", { name: /protect/i })).toBeTruthy();
      expect(screen.getByRole("button", { name: /normal swing/i })).toBeTruthy();
    });

    it("calls onDispatch with protect modifier", async () => {
      const onDispatch = vi.fn();
      render(
        <DecisionButtons
          pendingDecision={decision}
          strategy="balanced"
          onSkip={noop}
          onDispatch={onDispatch}
        />,
      );
      await userEvent.click(screen.getByRole("button", { name: /protect/i }));
      expect(onDispatch).toHaveBeenCalledWith({
        type: "set_one_pitch_modifier",
        payload: "protect",
      });
    });

    it("calls onDispatch with normal modifier", async () => {
      const onDispatch = vi.fn();
      render(
        <DecisionButtons
          pendingDecision={decision}
          strategy="balanced"
          onSkip={noop}
          onDispatch={onDispatch}
        />,
      );
      await userEvent.click(screen.getByRole("button", { name: /normal swing/i }));
      expect(onDispatch).toHaveBeenCalledWith({
        type: "set_one_pitch_modifier",
        payload: "normal",
      });
    });
  });

  // ---------------------------------------------------------------------------
  // ibb
  // ---------------------------------------------------------------------------
  describe("ibb", () => {
    const decision: DecisionType = { kind: "ibb" };

    it("renders IBB prompt, Yes and Skip buttons", () => {
      render(
        <DecisionButtons
          pendingDecision={decision}
          strategy="balanced"
          onSkip={noop}
          onDispatch={noop}
        />,
      );
      expect(screen.getByText(/intentional walk/i)).toBeTruthy();
      expect(screen.getByRole("button", { name: /yes, walk them/i })).toBeTruthy();
      expect(screen.getByRole("button", { name: /skip/i })).toBeTruthy();
    });

    it("calls onDispatch with intentional_walk on Yes click", async () => {
      const onDispatch = vi.fn();
      render(
        <DecisionButtons
          pendingDecision={decision}
          strategy="balanced"
          onSkip={noop}
          onDispatch={onDispatch}
        />,
      );
      await userEvent.click(screen.getByRole("button", { name: /yes, walk them/i }));
      expect(onDispatch).toHaveBeenCalledWith({ type: "intentional_walk" });
    });
  });

  // ---------------------------------------------------------------------------
  // unknown kind → null
  // ---------------------------------------------------------------------------
  it("renders nothing for an unknown decision kind", () => {
    const decision = { kind: "unknown" } as unknown as DecisionType;
    const { container } = render(
      <DecisionButtons
        pendingDecision={decision}
        strategy="balanced"
        onSkip={noop}
        onDispatch={noop}
      />,
    );
    expect(container.firstChild).toBeNull();
  });

  // ---------------------------------------------------------------------------
  // pinch_hitter
  // ---------------------------------------------------------------------------
  describe("pinch_hitter — no bench (fallback to strategy buttons)", () => {
    const decision: DecisionType = {
      kind: "pinch_hitter",
      candidates: [],
      teamIdx: 0,
      lineupIdx: 0,
    };

    it("renders pinch hitter prompt and strategy buttons when no bench available", () => {
      render(
        <DecisionButtons
          pendingDecision={decision}
          strategy="balanced"
          onSkip={noop}
          onDispatch={noop}
        />,
      );
      expect(screen.getByText(/send up a pinch hitter/i)).toBeTruthy();
      expect(screen.getByRole("button", { name: /contact/i })).toBeTruthy();
      expect(screen.getByRole("button", { name: /power/i })).toBeTruthy();
      expect(screen.getByRole("button", { name: /skip/i })).toBeTruthy();
    });

    it("calls onDispatch with set_pinch_hitter_strategy on strategy click when no bench", async () => {
      const onDispatch = vi.fn();
      render(
        <DecisionButtons
          pendingDecision={decision}
          strategy="balanced"
          onSkip={noop}
          onDispatch={onDispatch}
        />,
      );
      await userEvent.click(screen.getByRole("button", { name: /^contact$/i }));
      expect(onDispatch).toHaveBeenCalledWith({
        type: "set_pinch_hitter_strategy",
        payload: "contact",
      });
    });
  });

  describe("pinch_hitter — with bench candidates", () => {
    const decision: DecisionType = {
      kind: "pinch_hitter",
      candidates: [
        { id: "b1", name: "Bench Player 1", position: "LF", contactMod: 10, powerMod: 5 },
        { id: "b2", name: "Bench Player 2", contactMod: 0, powerMod: 0 },
      ],
      teamIdx: 0,
      lineupIdx: 3,
    };

    it("renders player selector and confirm button when bench is available", () => {
      render(
        <DecisionButtons
          pendingDecision={decision}
          strategy="balanced"
          onSkip={noop}
          onDispatch={noop}
        />,
      );
      expect(screen.getByText(/send up a pinch hitter/i)).toBeTruthy();
      expect(screen.getByTestId("pinch-hitter-select")).toBeTruthy();
      expect(screen.getByRole("button", { name: /send up pinch hitter/i })).toBeTruthy();
      expect(screen.getByRole("button", { name: /skip/i })).toBeTruthy();
    });

    it("dispatches make_substitution and set_pinch_hitter_strategy on confirm", async () => {
      const onDispatch = vi.fn();
      render(
        <DecisionButtons
          pendingDecision={decision}
          strategy="balanced"
          onSkip={noop}
          onDispatch={onDispatch}
        />,
      );
      await userEvent.click(screen.getByRole("button", { name: /send up pinch hitter/i }));
      expect(onDispatch).toHaveBeenCalledWith({
        type: "make_substitution",
        payload: { teamIdx: 0, kind: "batter", lineupIdx: 3, benchPlayerId: "b1" },
      });
      expect(onDispatch).toHaveBeenCalledWith({
        type: "set_pinch_hitter_strategy",
        payload: "contact",
      });
    });
  });

  // ---------------------------------------------------------------------------
  // defensive_shift
  // ---------------------------------------------------------------------------
  describe("defensive_shift", () => {
    const decision: DecisionType = { kind: "defensive_shift" };

    it("renders defensive shift prompt and Shift On / Normal Alignment buttons", () => {
      render(
        <DecisionButtons
          pendingDecision={decision}
          strategy="balanced"
          onSkip={noop}
          onDispatch={noop}
        />,
      );
      expect(screen.getByText(/deploy defensive shift/i)).toBeTruthy();
      expect(screen.getByRole("button", { name: /shift on/i })).toBeTruthy();
      expect(screen.getByRole("button", { name: /normal alignment/i })).toBeTruthy();
      expect(screen.getByRole("button", { name: /skip/i })).toBeTruthy();
    });

    it("calls onDispatch with set_defensive_shift true on Shift On click", async () => {
      const onDispatch = vi.fn();
      render(
        <DecisionButtons
          pendingDecision={decision}
          strategy="balanced"
          onSkip={noop}
          onDispatch={onDispatch}
        />,
      );
      await userEvent.click(screen.getByRole("button", { name: /shift on/i }));
      expect(onDispatch).toHaveBeenCalledWith({
        type: "set_defensive_shift",
        payload: true,
      });
    });

    it("calls onDispatch with set_defensive_shift false on Normal Alignment click", async () => {
      const onDispatch = vi.fn();
      render(
        <DecisionButtons
          pendingDecision={decision}
          strategy="balanced"
          onSkip={noop}
          onDispatch={onDispatch}
        />,
      );
      await userEvent.click(screen.getByRole("button", { name: /normal alignment/i }));
      expect(onDispatch).toHaveBeenCalledWith({
        type: "set_defensive_shift",
        payload: false,
      });
    });
  });
});

// ---------------------------------------------------------------------------
// selectedCandidateId resets when pendingDecision changes
// ---------------------------------------------------------------------------

describe("pinch_hitter — selectedCandidateId resets when decision changes", () => {
  it("resets selected candidate when pendingDecision prop changes to a new pinch_hitter decision", async () => {
    const decision1: DecisionType = {
      kind: "pinch_hitter",
      candidates: [
        { id: "b1", name: "First Sub", position: "LF", contactMod: 0, powerMod: 0 },
        { id: "b2", name: "Second Sub", position: "RF", contactMod: 5, powerMod: 0 },
      ],
      teamIdx: 0,
      lineupIdx: 2,
    };
    const decision2: DecisionType = {
      kind: "pinch_hitter",
      candidates: [
        { id: "b3", name: "Third Sub", position: "CF", contactMod: 0, powerMod: 0 },
        { id: "b4", name: "Fourth Sub", position: "DH", contactMod: 0, powerMod: 0 },
      ],
      teamIdx: 0,
      lineupIdx: 5,
    };

    const { rerender } = render(
      <DecisionButtons
        pendingDecision={decision1}
        strategy="balanced"
        onSkip={noop}
        onDispatch={noop}
      />,
    );

    // Initial render: first candidate (b1) is selected.
    const select = screen.getByTestId("pinch-hitter-select") as HTMLSelectElement;
    expect(select.value).toBe("b1");

    // Manually select the second candidate.
    await userEvent.selectOptions(select, "b2");
    expect(select.value).toBe("b2");

    // Switch to a completely different pinch_hitter decision.
    rerender(
      <DecisionButtons
        pendingDecision={decision2}
        strategy="balanced"
        onSkip={noop}
        onDispatch={noop}
      />,
    );

    // The selection must have reset to the first candidate of the new decision (b3).
    const select2 = screen.getByTestId("pinch-hitter-select") as HTMLSelectElement;
    expect(select2.value).toBe("b3");
  });

  it("keeps the selected candidate when another bench player leaves the list", async () => {
    const candidate = (id: string) => ({ id, name: id, contactMod: 0, powerMod: 0 });
    const decision = (ids: string[]): DecisionType => ({
      kind: "pinch_hitter",
      candidates: ids.map(candidate),
      teamIdx: 0,
      lineupIdx: 2,
    });
    const ui = (ids: string[]) => (
      <DecisionButtons
        pendingDecision={decision(ids)}
        strategy="balanced"
        onSkip={noop}
        onDispatch={noop}
      />
    );
    const { rerender } = render(ui(["b1", "b2", "b3"]));
    await userEvent.selectOptions(screen.getByTestId("pinch-hitter-select"), "b3");
    rerender(ui(["b1", "b3"]));
    expect(screen.getByTestId("pinch-hitter-select")).toHaveValue("b3");
  });

  it("offers to challenge a call, showing how it looked and the challenges left", async () => {
    const onDispatch = vi.fn();
    const onSkip = vi.fn();
    render(
      <DecisionButtons
        pendingDecision={{
          kind: "challenge",
          call: "strike",
          callNumber: 3,
          look: "wrong",
          missed: false,
          teamIdx: 0,
          challengesLeft: 1,
        }}
        strategy="balanced"
        onSkip={onSkip}
        onDispatch={onDispatch}
      />,
    );
    expect(screen.getByText("Called strike 3. Challenge it?")).toBeInTheDocument();
    expect(screen.getByText("Looked like a miss · 1 challenge left")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Challenge" }));
    expect(onDispatch).toHaveBeenCalledWith({ type: "challenge_call" });
    await userEvent.click(screen.getByRole("button", { name: "Accept call" }));
    expect(onSkip).toHaveBeenCalledOnce();
  });
});
