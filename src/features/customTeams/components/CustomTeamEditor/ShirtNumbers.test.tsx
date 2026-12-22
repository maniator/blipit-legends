import * as React from "react";

import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { makePlayer, makeTeam } from "@test/helpers/customTeams";

import CustomTeamEditor from "./index";

window.HTMLElement.prototype.scrollIntoView = vi.fn();

const updateTeam = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@shared/hooks/useCustomTeams", () => ({
  useCustomTeams: () => ({ teams: [], loading: false, createTeam: vi.fn(), updateTeam }),
}));

const POSITIONS = ["C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"];
const lineup = POSITIONS.map((position, i) =>
  makePlayer({ id: `pl_${i}`, name: `Player ${i}`, position, jerseyNumber: 10 + i }),
);
const pitchers = [makePlayer({ role: "pitcher", id: "pl_p", name: "Pitcher", jerseyNumber: 45 })];
const team = makeTeam({
  abbreviation: "EAG",
  roster: { schemaVersion: 1, lineup, bench: [], pitchers },
});

const numberField = (name: string) =>
  within(
    screen.getByDisplayValue(name).closest<HTMLElement>("[data-testid='custom-team-player-row']")!,
  ).getByLabelText<HTMLInputElement>("Number");
const type = (name: string, value: string) =>
  fireEvent.change(numberField(name), { target: { value } });
const save = () => fireEvent.click(screen.getByTestId("custom-team-save-button"));

beforeEach(() => {
  updateTeam.mockClear();
  render(<CustomTeamEditor team={team} onSave={vi.fn()} onCancel={vi.fn()} />);
});

describe("shirt numbers in the team editor", () => {
  it("can be changed and are saved", async () => {
    expect(numberField("Player 0").value).toBe("10");
    type("Player 0", "0");
    save();
    await waitFor(() => expect(updateTeam).toHaveBeenCalled());
    expect(updateTeam.mock.calls[0][1].roster.lineup[0].jerseyNumber).toBe(0);
  });

  it("say at once who wears a taken number, and can't be saved until that is solved", async () => {
    type("Player 0", "45");
    expect(screen.getByText("Pitcher also wears number 45.")).toBeTruthy();
    expect(numberField("Player 0").getAttribute("aria-invalid")).toBe("true");
    expect(numberField("Player 1").getAttribute("aria-invalid")).toBe("false");

    save();
    expect(screen.getByRole("alert").textContent).toBe(
      "Player 0 and Pitcher both wear number 45. Give one of them another number.",
    );
    expect(updateTeam).not.toHaveBeenCalled();

    type("Player 0", "46");
    expect(screen.queryByText(/also wears/)).toBeNull();
    save();
    await waitFor(() => expect(updateTeam).toHaveBeenCalled());
  });

  it("take no more than two digits, and nothing else", () => {
    type("Player 0", "-1.234x");
    expect(numberField("Player 0").value).toBe("12");
  });

  it("show the number that an emptied field keeps", () => {
    type("Player 0", "");
    expect(numberField("Player 0").value).toBe("");
    expect(numberField("Player 0").placeholder).toBe("10");
  });
});
