import { fireEvent, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { makePlayer, makeTeam } from "@test/helpers/customTeams";
import { openPlayer, renderEditor, save } from "@test/helpers/teamEditor";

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

const numberField = () => screen.getByTestId<HTMLInputElement>("custom-team-player-number-input");
const type = (value: string) => fireEvent.change(numberField(), { target: { value } });

beforeEach(() => {
  updateTeam.mockClear();
  renderEditor({ team });
  openPlayer("Player 0");
});

describe("shirt numbers in the team editor", () => {
  it("can be changed and are saved", async () => {
    expect(numberField().value).toBe("10");
    type("0");
    await save();
    await waitFor(() => expect(updateTeam).toHaveBeenCalled());
    expect(updateTeam.mock.calls[0][1].roster.lineup[0].jerseyNumber).toBe(0);
  });

  it("say at once who wears a taken number, and can't be saved until that is solved", async () => {
    type("45");
    expect(screen.getByText("Pitcher also wears number 45.")).toBeTruthy();
    expect(numberField().getAttribute("aria-invalid")).toBe("true");

    await save();
    expect(screen.getByTestId("custom-team-editor-error-summary")).toHaveTextContent(
      "Player 0 and Pitcher both wear number 45. Give one of them another number.",
    );
    expect(updateTeam).not.toHaveBeenCalled();

    openPlayer("Player 0");
    type("46");
    expect(screen.queryByText(/also wears/)).toBeNull();
    await save();
    await waitFor(() => expect(updateTeam).toHaveBeenCalled());
  });

  it("take no more than two digits, and nothing else", () => {
    type("-1.234x");
    expect(numberField().value).toBe("12");
  });

  it("show the number that an emptied field keeps", () => {
    type("");
    expect(numberField().value).toBe("");
    expect(numberField().placeholder).toBe("10");
  });
});
