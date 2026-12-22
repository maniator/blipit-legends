import * as React from "react";

import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";

import HomeScreen from "./index";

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

  it("does NOT show the report links when onContact is not provided", () => {
    render(<HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} />);
    expect(screen.queryByTestId("home-contact-button")).not.toBeInTheDocument();
    expect(screen.queryByTestId("home-report-link")).not.toBeInTheDocument();
  });

  it("opens the GitHub forms in a new tab", () => {
    render(
      <HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} onContact={noop} />,
    );
    const link = screen.getByRole("link", { name: "Report a bug or idea" });
    expect(link).toHaveAttribute(
      "href",
      "https://github.com/maniator/blipit-legends/issues/new/choose",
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

  it("calls onContact when the email button is clicked", () => {
    const onContact = vi.fn();
    render(
      <HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} onContact={onContact} />,
    );
    fireEvent.click(screen.getByTestId("home-contact-button"));
    expect(onContact).toHaveBeenCalled();
  });

  it("shows creator attribution link", () => {
    render(<HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} />);
    const creatorLink = screen.getByRole("link", { name: /naftali.dev/i });
    expect(creatorLink).toBeInTheDocument();
    expect(creatorLink).toHaveAttribute("href", "https://naftali.dev");
  });

  it("always shows the League Mode teaser", () => {
    render(<HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} />);
    expect(screen.getByTestId("league-play-teaser")).toBeInTheDocument();
    expect(screen.getByText(/league mode/i)).toBeInTheDocument();
  });

  it("shows idle league CTA with Start a Season button", () => {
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
    expect(screen.getByText("Start a Season")).toBeInTheDocument();
    expect(screen.queryByTestId("home-continue-season-button")).not.toBeInTheDocument();
  });

  it("shows active-season CTA with Continue button + season label", () => {
    const onContinueSeason = vi.fn();
    render(
      <HomeScreen
        onNewGame={noop}
        onLoadSaves={noop}
        onManageTeams={noop}
        activeSeasonId="season_1"
        activeSeasonLabel="Spring 2026 · day 3 / 14"
        onContinueSeason={onContinueSeason}
      />,
    );

    expect(screen.getByText(/continue season/i)).toBeInTheDocument();
    expect(screen.getByText("Spring 2026 · day 3 / 14")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("home-continue-season-button"));
    expect(onContinueSeason).toHaveBeenCalled();
    expect(screen.queryByTestId("home-browse-leagues-button")).not.toBeInTheDocument();
  });
});

// ---------------------------------------------------------------------------
// Story 7.1 — F2: logo uses PNG srcset (no SVG raster wrapper)
// ---------------------------------------------------------------------------
describe("HomeScreen — logo PNG srcset (F2)", () => {
  const noop = vi.fn();

  it("renders the logo as a PNG img (not SVG)", () => {
    render(<HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} />);
    const img = screen.getByRole("img", { name: /blipit baseball legends/i });
    expect(img.getAttribute("src")).toMatch(/\.png$/i);
    expect(img.getAttribute("src")).not.toMatch(/\.svg$/i);
  });

  it("logo img has srcSet with 192w and 512w PNG variants", () => {
    render(<HomeScreen onNewGame={noop} onLoadSaves={noop} onManageTeams={noop} />);
    const img = screen.getByRole("img", { name: /blipit baseball legends/i });
    const srcSet = img.getAttribute("srcset") ?? "";
    expect(srcSet).toContain("192w");
    expect(srcSet).toContain("512w");
    expect(srcSet).not.toContain(".svg");
  });
});
