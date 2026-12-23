import * as React from "react";

import type { Strategy } from "@feat/gameplay/context/index";
import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import StrategyPicker from "./index";
import { STRATEGIES } from "./strategies";

const Game: React.FunctionComponent<{
  onChange?: (strategy: Strategy) => void;
  decisionWaiting?: boolean;
}> = ({ onChange, decisionWaiting }) => {
  const [strategy, setStrategy] = React.useState<Strategy>("power");
  return (
    <StrategyPicker
      strategy={strategy}
      decisionWaiting={decisionWaiting}
      onChange={(next) => {
        onChange?.(next);
        setStrategy(next);
      }}
    />
  );
};

const button = () => screen.getByTestId("strategy-button");
const choice = (name: string) =>
  within(screen.getByRole("group", { name: "Strategy" })).getByRole("button", {
    name: new RegExp(`^${name}`),
  });

describe("StrategyPicker", () => {
  it("says what the strategy in use does before it is opened", () => {
    render(<Game />);
    expect(button()).toHaveAccessibleName(/^Strategy: Power/);
    expect(button()).toHaveAccessibleDescription(STRATEGIES[4].effect);
    expect(button()).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
  });

  it("lists every strategy with what it does, starting at the one in use", async () => {
    render(<Game />);
    await userEvent.click(button());
    for (const { name, effect } of STRATEGIES) {
      expect(choice(name)).toHaveAccessibleName(`${name} ${effect}`);
      expect(choice(name)).toHaveAttribute("aria-pressed", String(name === "Power"));
    }
    expect(choice("Power")).toHaveFocus();
  });

  it("changes the strategy with one press, closes and gives focus back", async () => {
    const onChange = vi.fn();
    render(<Game onChange={onChange} />);
    await userEvent.click(button());
    await userEvent.click(choice("Contact"));
    expect(onChange).toHaveBeenCalledExactlyOnceWith("contact");
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(button()).toHaveAccessibleName(/^Strategy: Contact/);
    expect(button()).toHaveFocus();
  });

  it("changes nothing while a keyboard only looks through the list", async () => {
    const onChange = vi.fn();
    render(<Game onChange={onChange} />);
    button().focus();
    await userEvent.keyboard("{Enter}{ArrowUp}{ArrowDown}");
    await userEvent.tab({ shift: true });
    expect(choice("Contact")).toHaveFocus();
    expect(onChange).not.toHaveBeenCalled();
    await userEvent.keyboard("{Enter}");
    expect(onChange).toHaveBeenCalledExactlyOnceWith("contact");
  });

  it("closes on Escape without a change, and without closing anything around it", async () => {
    const onChange = vi.fn();
    const outside = vi.fn();
    document.addEventListener("keydown", outside);
    render(<Game onChange={onChange} />);
    await userEvent.click(button());
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("group")).not.toBeInTheDocument();
    expect(button()).toHaveFocus();
    expect(outside).not.toHaveBeenCalled();
    // Closed, it leaves the key to the panel.
    await userEvent.keyboard("{Escape}");
    expect(outside).toHaveBeenCalledOnce();
    expect(onChange).not.toHaveBeenCalled();
    document.removeEventListener("keydown", outside);
  });
});

describe("StrategyPicker on a phone", () => {
  beforeEach(() => {
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query.includes("768px") }));
  });
  afterEach(() => vi.unstubAllGlobals());

  it("opens a sheet with every strategy, and closes it with the choice", async () => {
    const onChange = vi.fn();
    render(<Game onChange={onChange} />);
    await userEvent.click(button());
    const sheet = within(screen.getByTestId("strategy-sheet"));
    expect(sheet.getAllByRole("button")).toHaveLength(STRATEGIES.length + 1);
    await userEvent.click(choice("Contact"));
    expect(onChange).toHaveBeenCalledExactlyOnceWith("contact");
    expect(screen.queryByTestId("strategy-sheet")).not.toBeInTheDocument();
    expect(button()).toHaveFocus();
  });

  it.each([
    ["its close button", () => userEvent.click(screen.getByLabelText("Close strategies"))],
    ["Escape", () => userEvent.keyboard("{Escape}")],
    ["a tap beside it", () => userEvent.click(document.body)],
    ["its own button", () => userEvent.click(button())],
  ])("closes with %s and changes nothing", async (_, act) => {
    const onChange = vi.fn();
    render(<Game onChange={onChange} />);
    await userEvent.click(button());
    await act();
    expect(screen.queryByTestId("strategy-sheet")).not.toBeInTheDocument();
    expect(onChange).not.toHaveBeenCalled();
  });

  it("gets out of the way of a timed decision", async () => {
    const { rerender } = render(<Game />);
    await userEvent.click(button());
    rerender(<Game decisionWaiting />);
    expect(screen.queryByTestId("strategy-sheet")).not.toBeInTheDocument();
    expect(button()).toHaveFocus();
    // A press that was meant for the sheet lands on nothing.
    const pressed = vi.fn();
    document.body.addEventListener("click", pressed);
    await userEvent.click(document.body);
    document.body.removeEventListener("click", pressed);
    expect(pressed).not.toHaveBeenCalled();
    // Nor does it open the sheet again over the question.
    await userEvent.click(button());
    expect(screen.queryByTestId("strategy-sheet")).not.toBeInTheDocument();
    // A moment later it can be opened while the question waits.
    await waitFor(async () => {
      await userEvent.click(button());
      expect(screen.getByTestId("strategy-sheet")).toBeInTheDocument();
    });
  });
});
