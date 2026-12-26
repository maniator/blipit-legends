import * as React from "react";

import { sendEvent } from "@shared/utils/analytics";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import HomeScreen from "./index";

vi.mock("@shared/utils/analytics", () => ({ sendEvent: vi.fn() }));

describe("HomeScreen", () => {
  const noop = vi.fn();

  it("renders the home screen", () => {
    render(<HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} />);
    expect(screen.getByTestId("home-screen")).toBeInTheDocument();
  });

  it("shows the New Game button", () => {
    render(<HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} />);
    expect(screen.getByTestId("home-new-game-button")).toBeInTheDocument();
  });

  it("shows the Load Saved Game button", () => {
    render(<HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} />);
    expect(screen.getByTestId("home-load-saves-button")).toBeInTheDocument();
  });

  it("shows the Manage Teams button", () => {
    render(<HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} />);
    expect(screen.getByTestId("home-manage-teams-button")).toBeInTheDocument();
  });

  it("does NOT show Resume button when onResumeCurrent is not provided", () => {
    render(<HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} />);
    expect(screen.queryByTestId("home-resume-current-game-button")).not.toBeInTheDocument();
  });

  it("shows Resume button when onResumeCurrent is provided", () => {
    render(
      <HomeScreen
        onNewGame={noop}
        onLoadSaves={noop}
        onManageTeams={noop}
        onResumeCurrent={noop}
      />,
    );
    expect(screen.getByTestId("home-resume-current-game-button")).toBeInTheDocument();
  });

  it("calls onNewGame when New Game button is clicked", () => {
    const onNewGame = vi.fn();
    render(<HomeScreen onNewGame={onNewGame} onLoadSaves={noop} onManageTeams={noop} />);
    fireEvent.click(screen.getByTestId("home-new-game-button"));
    expect(onNewGame).toHaveBeenCalled();
  });

  it("calls onLoadSaves when Load Saved Game button is clicked", () => {
    const onLoadSaves = vi.fn();
    render(<HomeScreen onNewGame={noop} onLoadSaves={onLoadSaves} onManageTeams={noop} />);
    fireEvent.click(screen.getByTestId("home-load-saves-button"));
    expect(onLoadSaves).toHaveBeenCalled();
  });

  it("calls onManageTeams when Manage Teams button is clicked", () => {
    const onManageTeams = vi.fn();
    render(<HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={onManageTeams} />);
    fireEvent.click(screen.getByTestId("home-manage-teams-button"));
    expect(onManageTeams).toHaveBeenCalled();
  });

  it("calls onResumeCurrent when Resume button is clicked", () => {
    const onResumeCurrent = vi.fn();
    render(
      <HomeScreen
        onNewGame={noop}
        onLoadSaves={noop}
        onManageTeams={noop}
        onResumeCurrent={onResumeCurrent}
      />,
    );
    fireEvent.click(screen.getByTestId("home-resume-current-game-button"));
    expect(onResumeCurrent).toHaveBeenCalled();
  });

  it("does NOT show Help button when onHelp is not provided", () => {
    render(<HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} />);
    expect(screen.queryByTestId("home-help-button")).not.toBeInTheDocument();
  });

  it("shows Help button when onHelp is provided", () => {
    render(<HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} onHelp={noop} />);
    expect(screen.getByTestId("home-help-button")).toBeInTheDocument();
  });

  it("calls onHelp when Help button is clicked", () => {
    const onHelp = vi.fn();
    render(<HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} onHelp={onHelp} />);
    fireEvent.click(screen.getByTestId("home-help-button"));
    expect(onHelp).toHaveBeenCalled();
  });

  it("links to the help, for search engines and for opening it in a new tab", () => {
    const onHelp = vi.fn();
    render(<HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} onHelp={onHelp} />);
    const link = screen.getByRole("link", { name: "How to Play" });
    expect(link).toHaveAttribute("href", "/help/");
    fireEvent.click(link, { ctrlKey: true });
    expect(onHelp).not.toHaveBeenCalled();
  });

  it("does NOT show Career Stats button when onCareerStats is not provided", () => {
    render(<HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} />);
    expect(screen.queryByTestId("home-career-stats-button")).not.toBeInTheDocument();
  });

  it("shows Career Stats button when onCareerStats is provided", () => {
    render(
      <HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} onCareerStats={noop} />,
    );
    expect(screen.getByTestId("home-career-stats-button")).toBeInTheDocument();
  });

  it("calls onCareerStats when Career Stats button is clicked", () => {
    const onCareerStats = vi.fn();
    render(
      <HomeScreen
        onNewGame={noop}
        onLoadSaves={noop}
        onManageTeams={noop}
        onCareerStats={onCareerStats}
      />,
    );
    fireEvent.click(screen.getByTestId("home-career-stats-button"));
    expect(onCareerStats).toHaveBeenCalled();
  });

  it("orders the shortcuts like the header", () => {
    const { container } = render(
      <HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} onCareerStats={noop} />,
    );
    const allButtons = Array.from(container.querySelectorAll("button"));
    const careerIndex = allButtons.findIndex(
      (btn) => btn.dataset.testid === "home-career-stats-button",
    );
    const manageIndex = allButtons.findIndex(
      (btn) => btn.dataset.testid === "home-manage-teams-button",
    );
    expect(careerIndex).toBeGreaterThanOrEqual(0);
    expect(manageIndex).toBeGreaterThanOrEqual(0);
    expect(careerIndex).toBeGreaterThan(manageIndex);
  });

  it("does NOT show the report link when onContact is not provided", () => {
    render(<HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} />);
    expect(screen.queryByTestId("home-report-link")).not.toBeInTheDocument();
  });

  it("opens the GitHub forms in a new tab", () => {
    render(
      <HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} onContact={noop} />,
    );
    const link = screen.getByRole("link", { name: "Report a bug or idea" });
    expect(link).toHaveAttribute(
      "href",
      "https://github.com/gumlark/blipit-legends/issues/new/choose",
    );
    expect(link).toHaveAttribute("target", "_blank");
  });

  it("opens the contact page instead of GitHub when offline", () => {
    const onLine = vi.spyOn(navigator, "onLine", "get").mockReturnValue(false);
    const onContact = vi.fn();
    render(
      <HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} onContact={onContact} />,
    );
    const stayed = !fireEvent.click(screen.getByTestId("home-report-link"));
    onLine.mockRestore();
    expect(stayed).toBe(true);
    expect(onContact).toHaveBeenCalledOnce();
  });

  it("links to the studio, in a new tab", () => {
    render(<HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} />);
    const studioLink = screen.getByRole("link", { name: "A Gumlark game" });
    expect(studioLink).toHaveAttribute("href", "https://gumlark.com/?utm_source=blipit");
    expect(studioLink).toHaveAttribute("target", "_blank");
    expect(studioLink).toHaveAttribute("rel", "noopener noreferrer");
    expect(sendEvent).not.toHaveBeenCalled();
    fireEvent.click(studioLink);
    expect(vi.mocked(sendEvent).mock.calls).toEqual([["link_clicked", { link: "gumlark" }]]);
    expect(screen.queryByText(/created by/i)).toBeNull();
  });

  it("shows which version is running", () => {
    render(<HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} />);
    expect(screen.getByTestId("home-version")).toHaveTextContent(/^Version \S+/);
  });

  it("always shows the League Mode teaser", () => {
    render(<HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} />);
    expect(screen.getByTestId("league-play-teaser")).toBeInTheDocument();
  });

  const coast = { id: "a", name: "Coast League", progress: "Day 3 / 14" };
  const hill = { id: "b", name: "Hill League", progress: "The final" };
  const showLeagues = (leagues?: React.ComponentProps<typeof HomeScreen>["leagues"]) => {
    const calls = { onContinueSeason: vi.fn(), onOpenLeagues: vi.fn(), onStartLeague: vi.fn() };
    render(
      <HomeScreen
        onNewGame={noop}
        onLoadSaves={noop}
        onManageTeams={noop}
        leagues={leagues}
        {...calls}
      />,
    );
    return calls;
  };
  it("reserves the league action and prevents an early start during loading", () => {
    const calls = showLeagues(undefined);
    const card = screen.getByTestId("league-play-teaser");
    expect(card).toHaveAttribute("aria-busy", "true");
    const start = within(card).getByRole("button");
    expect(start).toBeDisabled();
    fireEvent.click(start);
    expect(calls.onOpenLeagues).not.toHaveBeenCalled();
    expect(calls.onStartLeague).not.toHaveBeenCalled();
  });

  it("starts a first league over the leagues page", () => {
    const calls = showLeagues({ inPlay: [], hasPastSeasons: false });
    fireEvent.click(screen.getByRole("button", { name: "Start a League" }));
    expect(calls.onOpenLeagues).toHaveBeenCalledOnce();
    expect(calls.onStartLeague).not.toHaveBeenCalled();
  });

  it("opens setup directly between seasons and still offers the hub", () => {
    const calls = showLeagues({ inPlay: [], hasPastSeasons: true });
    fireEvent.click(screen.getByRole("button", { name: "Start a League" }));
    expect(calls.onStartLeague).toHaveBeenCalledOnce();
    fireEvent.click(screen.getByTestId("home-leagues-button"));
    expect(calls.onOpenLeagues).toHaveBeenCalledOnce();
  });

  it("continues a named league without exposing the name in recordings", () => {
    const calls = showLeagues({ inPlay: [coast], hasPastSeasons: false });
    const row = screen.getByRole("button", { name: /Continue Coast League Day 3 \/ 14/ });
    expect(row).toHaveTextContent("Day 3 / 14");
    expect(row.closest("[data-recording=shown]")).toBeNull();
    fireEvent.click(row);
    expect(calls.onContinueSeason).toHaveBeenCalledExactlyOnceWith("a");
    fireEvent.click(screen.getByTestId("home-leagues-button"));
    expect(calls.onOpenLeagues).toHaveBeenCalledOnce();
  });

  it("keeps the three most recent leagues in order, with progress and the full count", () => {
    const inPlay = [hill, coast, { ...coast, id: "c" }, { ...coast, id: "d" }];
    const calls = showLeagues({ inPlay, hasPastSeasons: true });
    const rows = screen.getAllByTestId("home-league-row");
    expect(rows).toHaveLength(3);
    expect(rows[0]).toHaveTextContent("Hill League The final");
    expect(rows[1]).toHaveTextContent("Coast League Day 3 / 14");
    fireEvent.click(rows[1]);
    expect(calls.onContinueSeason).toHaveBeenCalledExactlyOnceWith("a");
    const all = screen.getByTestId("home-leagues-button");
    expect(all).toHaveTextContent("4 in play");
    fireEvent.click(all);
    expect(calls.onOpenLeagues).toHaveBeenCalledOnce();
  });

  it("leads with the league picker and distinguishes an unfinished game from its season", () => {
    const open = vi.fn();
    const resume = vi.fn();
    render(
      <HomeScreen
        onNewGame={noop}
        onLoadSaves={noop}
        onManageTeams={noop}
        onOpenLeagues={open}
        onResumeCurrent={resume}
        leagues={{
          inPlay: [hill, coast],
          hasPastSeasons: false,
          games: [
            {
              id: "test",
              league: hill.name,
              current: true,
              matchup: "Coast at Ridge",
              line: "3–1 · Inning 5",
            },
          ],
        }}
      />,
    );
    const buttons = screen.getAllByRole("button");
    expect(buttons[0]).toHaveTextContent("Your Leagues (2)");
    expect(buttons[1]).toHaveTextContent("New Exhibition Game");
    fireEvent.click(buttons[0]);
    expect(open).toHaveBeenCalledOnce();
    const current = screen.getByTestId("home-resume-current-game-button");
    expect(current).toHaveTextContent(hill.name);
    expect(current.closest("[data-recording=shown]")).toBeNull();
    fireEvent.click(current);
    expect(resume).toHaveBeenCalledOnce();
  });

  it("names the game in HTML and offers the stats introduction before a first result", () => {
    const onStatsIntro = vi.fn();
    render(
      <HomeScreen
        onNewGame={noop}
        onLoadSaves={noop}
        onManageTeams={noop}
        onStatsIntro={onStatsIntro}
      />,
    );
    expect(screen.getByRole("heading", { name: "BlipIt Baseball Legends" })).toBeVisible();
    expect(screen.getByTestId("home-art")).toHaveAttribute("alt", "");
    fireEvent.click(screen.getByTestId("home-stats-intro"));
    expect(onStatsIntro).toHaveBeenCalledOnce();
  });
});
