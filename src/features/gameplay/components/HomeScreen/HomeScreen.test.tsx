import * as React from "react";

import { sendEvent } from "@shared/utils/analytics";
import { fireEvent, render, screen } from "@testing-library/react";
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

  it("renders Career Stats above Manage Teams when available", () => {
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
    expect(careerIndex).toBeLessThan(manageIndex);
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
    expect(screen.getByText(/league mode/i)).toBeInTheDocument();
  });

  it("shows idle league CTA with a button to start a league", () => {
    const onStartLeague = vi.fn();
    render(
      <HomeScreen
        onNewGame={noop}
        onLoadSaves={noop}
        onManageTeams={noop}
        onStartLeague={onStartLeague}
      />,
    );

    expect(screen.getByTestId("home-browse-leagues-button")).toBeInTheDocument();
    expect(screen.getByText("Start a League")).toBeInTheDocument();
    expect(screen.queryByTestId("home-continue-season-button")).not.toBeInTheDocument();
  });

  it("shows active-season CTA with Continue button + season label", () => {
    const onContinueSeason = vi.fn();
    render(
      <HomeScreen
        onNewGame={noop}
        onLoadSaves={noop}
        onManageTeams={noop}
        leaguesInPlay={[{ id: "season_1", label: "Spring 2026 · day 3 / 14" }]}
        onContinueSeason={onContinueSeason}
      />,
    );

    expect(screen.getByText(/continue season/i)).toBeInTheDocument();
    expect(screen.getByText("Spring 2026 · day 3 / 14")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("home-continue-season-button"));
    expect(onContinueSeason).toHaveBeenCalledExactlyOnceWith("season_1");
    expect(screen.queryByTestId("home-browse-leagues-button")).not.toBeInTheDocument();
  });

  it("lists several leagues in play, and leads to the page that shows them", () => {
    const onStartLeague = vi.fn();
    render(
      <HomeScreen
        onNewGame={noop}
        onLoadSaves={noop}
        onManageTeams={noop}
        leaguesInPlay={[
          { id: "a", label: "Coast League · day 3 / 14" },
          { id: "b", label: "Hill League · the final" },
        ]}
        onContinueSeason={noop}
        onStartLeague={onStartLeague}
      />,
    );
    const teaser = screen.getByTestId("league-play-teaser");
    expect(teaser).toHaveTextContent("2 Leagues in Play");
    expect(teaser).toHaveTextContent("Coast League · day 3 / 14");
    expect(teaser).toHaveTextContent("Hill League · the final");
    fireEvent.click(screen.getByRole("button", { name: "See your leagues" }));
    expect(onStartLeague).toHaveBeenCalledOnce();
  });
});

describe("HomeScreen logo", () => {
  it("is named, and says how tall it is so the menu doesn't jump when it loads", () => {
    const noop = vi.fn();
    render(<HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} />);
    const img = screen.getByRole("img", { name: "BlipIt Baseball Legends" });
    expect(img).toHaveAttribute("src", "/images/logo.svg");
    expect(img).toHaveAttribute("width");
    expect(img).toHaveAttribute("height");
  });
});
