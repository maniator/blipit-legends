import * as React from "react";

import { theme } from "@shared/theme";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { beforeEach, describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { eyesFor, eyesGroups, nextEyes, QUICK_EYES } from "../eyesOptions";
import { sanitizeBroadcastSettings, useBroadcastSettings } from "../settings";
import EyesPicker from ".";

const { final: state } = playGame(5);

const Harness: React.FunctionComponent = () => {
  const [settings, setSettings] = useBroadcastSettings();
  return (
    <ThemeProvider theme={theme}>
      <EyesPicker state={state} eyes={settings.eyes} onChoose={(eyes) => setSettings({ eyes })} />
      <output>{JSON.stringify(settings.eyes)}</output>
    </ThemeProvider>
  );
};
const saved = () => JSON.parse(screen.getByRole("status").textContent!);
const list = () => screen.getByRole<HTMLSelectElement>("combobox", { name: "Player or umpire" });

describe("the picker", () => {
  beforeEach(() => {
    localStorage.clear();
    render(<Harness />);
  });

  it("starts with the batter, and changes with one press", () => {
    expect(list().value).toBe("batter");
    fireEvent.click(screen.getByRole("button", { name: "Plate umpire" }));
    expect(saved()).toEqual({ kind: "role", role: "ump_plate" });
    expect(list().value).toBe("ump_plate");
    expect(screen.getByRole("button", { name: "Plate umpire" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });

  it("lists both teams by name and position, and all four umpires", () => {
    const groups = within(list()).getAllByRole("group");
    expect(groups).toHaveLength(4);
    for (const team of [groups[1]!, groups[2]!]) {
      const names = within(team).getAllByRole("option");
      expect(names.length).toBeGreaterThanOrEqual(9);
      for (const { textContent } of names)
        expect(textContent).toMatch(/^.+, (P|C|[123]B|SS|[LCR]F|DH)$/);
    }
    expect(within(groups[3]!).getAllByRole("option")).toHaveLength(4);
  });

  it("stays with a chosen player and says what happens on the bench", () => {
    const [, away] = eyesGroups(state);
    const { key, choice } = away!.options[2]!;
    fireEvent.change(list(), { target: { value: key } });
    expect(saved()).toEqual(choice);
    expect(screen.getByTestId("eyes-picker")).toHaveTextContent(/dugout/);
  });
});

describe("the choice", () => {
  it.each([
    [[1, 0, 0], [...QUICK_EYES]],
    [[0, 0, 0], QUICK_EYES.filter((role) => role !== "runner")],
  ])("goes round the quick ones with bases %s, and starts over", (baseLayout, wanted) => {
    const now = { ...state, baseLayout } as typeof state;
    let choice = nextEyes(now, { kind: "role", role: "SS" });
    const seen = wanted.map(() => {
      const { kind } = choice;
      const role = kind === "role" && choice.role;
      choice = nextEyes(now, choice);
      return role;
    });
    expect(seen).toEqual(wanted);
  });

  it("falls back to the batter for a player from another game", () => {
    expect(eyesFor(state, { kind: "player", team: 0, id: "nobody" })).toEqual({
      kind: "role",
      role: "batter",
    });
    const { choice } = eyesGroups(state)[2]!.options[0]!;
    expect(eyesFor(state, choice)).toEqual(choice);
  });

  it("survives storage, but nothing made up does", () => {
    const read = (eyes: unknown) => sanitizeBroadcastSettings({ watching: "eyes", eyes });
    expect(read({ kind: "role", role: "C" })).toMatchObject({
      watching: "eyes",
      eyes: { kind: "role", role: "C" },
    });
    expect(read({ kind: "player", team: 1, id: "x" }).eyes).toEqual({
      kind: "player",
      team: 1,
      id: "x",
    });
    for (const bad of [null, "C", { kind: "role", role: "toString" }, { kind: "player", team: 2 }])
      expect(read(bad).eyes).toBeNull();
  });
});
