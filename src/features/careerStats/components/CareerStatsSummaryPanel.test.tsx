import * as React from "react";

import { recordOf } from "@feat/careerStats/utils/gameChoices";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import CareerStatsSummaryPanel from "./CareerStatsSummaryPanel";

type Props = React.ComponentProps<typeof CareerStatsSummaryPanel>;

const show = (props: Partial<Props>) =>
  render(
    <CareerStatsSummaryPanel
      gamesName="Alpha League, Season 2"
      summary={recordOf([])}
      leaders={[]}
      gamesWithoutStats={0}
      onOpenPlayer={vi.fn()}
      {...props}
    />,
  );

const game = (runsFor: number, runsAgainst: number) =>
  ({ runsFor, runsAgainst }) as Parameters<typeof recordOf>[0][number];

describe("CareerStatsSummaryPanel", () => {
  it("says which games the numbers are of", () => {
    show({ summary: recordOf([game(3, 1), game(2, 2), game(0, 4)]), gamesWithoutStats: 1 });
    expect(screen.getByRole("status")).toHaveTextContent(
      "Alpha League, Season 2: 3 games, 1 of them without player stats",
    );
    expect(screen.getByTestId("summary-wl")).toHaveTextContent("1-1-1");
    // A tie is half a win, as in the standings.
    expect(screen.getByTestId("summary-winpct")).toHaveTextContent(".500");
    expect(screen.getByTestId("summary-rs")).toHaveTextContent("5");
    expect(screen.getByTestId("summary-ra")).toHaveTextContent("7");
    expect(screen.getByTestId("summary-diff")).toHaveTextContent("-2");
    expect(screen.getByTestId("summary-streak")).toHaveTextContent("L1");
    expect(screen.getByTestId("summary-last10")).toHaveTextContent("1-1-1");
  });

  it("has a place for every leader, also before there is one", () => {
    show({});
    expect(screen.getByRole("status")).toHaveTextContent("0 games");
    for (const label of ["Home runs", "Average", "RBI", "ERA", "Saves", "Strikeouts"]) {
      expect(screen.getByText(`${label}: none yet`)).toBeInTheDocument();
    }
  });

  it.each([
    ["hr", "hr-leader-card", 4, "4"],
    ["avg", "avg-leader-card", 0.312, ".312"],
    ["rbi", "rbi-leader-card", 9, "9"],
    ["era", "era-leader-card", 2.5, "2.50"],
    ["saves", "saves-leader-card", 3, "3"],
    ["strikeouts", "k-leader-card", 21, "21"],
  ] as const)("opens the leader in %s", (kind, testId, value, text) => {
    const onOpenPlayer = vi.fn();
    const leader = { kind, value, playerId: "p1", teamId: "us", name: "Zion Ellis", tiedWith: 0 };
    show({ leaders: [leader], onOpenPlayer });
    const card = screen.getByTestId(testId);
    expect(card).toHaveTextContent(text);
    expect(card).toHaveTextContent("Zion Ellis");
    fireEvent.click(card);
    expect(onOpenPlayer).toHaveBeenCalledWith("p1");
  });
});
