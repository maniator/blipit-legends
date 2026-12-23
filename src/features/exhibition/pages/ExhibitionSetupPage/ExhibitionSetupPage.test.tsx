import * as React from "react";

import { act, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router";
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("@shared/utils/rng", () => ({
  getSeed: vi.fn(() => 0xdeadbeef),
  reinitSeed: vi.fn(),
  generateFreshSeed: vi.fn(() => 0xdeadbeef),
}));

vi.mock("@feat/saves/components/SaveLimitNotice", () => ({
  default: ({ onOpenSaves }: { onOpenSaves: () => void }) => (
    <button onClick={onOpenSaves}>save limit notice</button>
  ),
}));

vi.mock("@shared/hooks/useCustomTeams", () => ({
  useCustomTeams: vi.fn(() => ({
    teams: [],
    loading: false,
    createTeam: vi.fn(),
    updateTeam: vi.fn(),
    deleteTeam: vi.fn(),
  })),
}));

const mockOnStartGame = vi.fn();
const mockNavigate = vi.fn();

vi.mock("react-router", async (importOriginal) => {
  const mod = await importOriginal<typeof import("react-router")>();
  return {
    ...mod,
    useOutletContext: vi.fn(() => ({ onStartGame: mockOnStartGame })),
    useNavigate: vi.fn(() => mockNavigate),
  };
});

import * as rngModule from "@shared/utils/rng";

import ExhibitionSetupPage from "./index";

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/exhibition/new"]}>
      <Routes>
        <Route path="/exhibition/new" element={<ExhibitionSetupPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("ExhibitionSetupPage", () => {
  beforeEach(async () => {
    vi.clearAllMocks();
    localStorage.clear();
    // Reset useCustomTeams to empty-teams default so each test is hermetic.
    // (vi.clearAllMocks does NOT reset mockReturnValue overrides.)
    const { useCustomTeams } = await import("@shared/hooks/useCustomTeams");
    vi.mocked(useCustomTeams).mockReturnValue({
      teams: [] as any,
      loading: false,
      createTeam: vi.fn(),
      updateTeam: vi.fn(),
      deleteTeam: vi.fn(),
      refresh: vi.fn(),
    });
  });

  it("renders the exhibition setup page", () => {
    renderPage();
    expect(screen.getByTestId("exhibition-setup-page")).toBeInTheDocument();
  });

  it("renders the Play Ball button", () => {
    renderPage();
    expect(screen.getByTestId("play-ball-button")).toBeInTheDocument();
  });

  it("shows the save limit notice, which opens the saves page", async () => {
    renderPage();
    await userEvent.click(screen.getByText("save limit notice"));
    expect(mockNavigate).toHaveBeenCalledWith("/saves");
  });

  it("renders the back-to-home button", () => {
    renderPage();
    expect(screen.getByTestId("new-game-back-home-button")).toBeInTheDocument();
  });

  it("renders the seed input pre-filled with a freshly generated seed", () => {
    renderPage();
    const seedInput = screen.getByTestId("seed-input") as HTMLInputElement;
    expect(seedInput.value).toBe((0xdeadbeef).toString(36));
  });

  it("back button calls navigate('/')", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByTestId("new-game-back-home-button"));
    expect(mockNavigate).toHaveBeenCalledWith("/");
  });

  it("shows validation error message when no custom teams are available on submit", async () => {
    const user = userEvent.setup();
    renderPage();
    await act(async () => {
      await user.click(screen.getByTestId("play-ball-button"));
    });
    // onStartGame must NOT be called with no custom teams
    expect(mockOnStartGame).not.toHaveBeenCalled();
    // A user-visible error must be rendered — not a silent no-op
    expect(screen.getByTestId("team-validation-error")).toBeInTheDocument();
    expect(screen.getByTestId("team-validation-error")).toHaveTextContent(
      /create at least two custom teams/i,
    );
  });

  it("custom teams happy path: calls onStartGame with correct custom team payload", async () => {
    const { useCustomTeams } = await import("@shared/hooks/useCustomTeams");
    const mockPlayer = (id: string, name: string, position: string) => ({
      id,
      name,
      position,
      batting: { contact: 60, power: 60, speed: 60 },
    });
    const mockPitcher = (id: string, name: string) => ({
      id,
      name,
      role: "SP" as const,
      batting: { contact: 40, power: 40, speed: 40 },
      pitching: { velocity: 60, control: 60, movement: 60 },
    });
    const mockTeam = (id: string, name: string) => ({
      id,
      name,
      city: "Testville",
      abbreviation: name.slice(0, 3).toUpperCase(),
      roster: {
        lineup: [
          mockPlayer(`${id}-p1`, "A One", "C"),
          mockPlayer(`${id}-p2`, "B Two", "1B"),
          mockPlayer(`${id}-p3`, "C Three", "2B"),
          mockPlayer(`${id}-p4`, "D Four", "3B"),
          mockPlayer(`${id}-p5`, "E Five", "SS"),
          mockPlayer(`${id}-p6`, "F Six", "LF"),
          mockPlayer(`${id}-p7`, "G Seven", "CF"),
          mockPlayer(`${id}-p8`, "H Eight", "RF"),
          mockPlayer(`${id}-p9`, "I Nine", "DH"),
        ],
        pitchers: [mockPitcher(`${id}-sp`, "Starter")],
        bench: [],
      },
    });
    vi.mocked(useCustomTeams).mockReturnValue({
      teams: [mockTeam("ct_away", "Away Team"), mockTeam("ct_home", "Home Team")] as any,
      loading: false,
      createTeam: vi.fn(),
      updateTeam: vi.fn(),
      deleteTeam: vi.fn(),
      refresh: vi.fn(),
    });

    const user = userEvent.setup();
    renderPage();

    expect(screen.getByRole("radio", { name: "Day" })).toBeChecked();
    await user.click(screen.getByRole("radio", { name: "Night" }));
    await act(async () => {
      await user.click(screen.getByTestId("play-ball-button"));
    });

    expect(mockOnStartGame).toHaveBeenCalledWith(
      expect.objectContaining({
        homeTeam: "ct_home",
        awayTeam: "ct_away",
        timeOfDay: "night",
        managedTeam: null,
        playerOverrides: expect.objectContaining({
          awayOrder: expect.any(Array),
          homeOrder: expect.any(Array),
        }),
      }),
    );
    expect(rngModule.reinitSeed).toHaveBeenCalled();
  });

  it("clicking Go to Manage Teams navigates to /teams", async () => {
    // Default render has zero custom teams — the "Go to Manage Teams" link shows
    const user = userEvent.setup();
    renderPage();
    const manageBtn = screen.getByRole("button", { name: /go to manage teams/i });
    await user.click(manageBtn);
    expect(mockNavigate).toHaveBeenCalledWith("/teams");
  });

  it("custom teams: clicking managed-Away radio shows the StarterPitcherSelector", async () => {
    const { useCustomTeams } = await import("@shared/hooks/useCustomTeams");
    const mockPlayer = (id: string) => ({
      id,
      name: `Player ${id}`,
      position: "OF",
      batting: { contact: 60, power: 60, speed: 60 },
    });
    const mockPitcher = (id: string) => ({
      id,
      name: `Pitcher ${id}`,
      role: "SP" as const,
      batting: { contact: 40, power: 40, speed: 40 },
      pitching: { velocity: 60, control: 60, movement: 60 },
    });
    const makeTeam = (id: string, name: string) => ({
      id,
      name,
      city: "Testville",
      abbreviation: name.slice(0, 3).toUpperCase(),
      roster: {
        lineup: Array.from({ length: 9 }, (_, i) => mockPlayer(`${id}-p${i}`)),
        pitchers: [mockPitcher(`${id}-sp`)],
        bench: [],
      },
    });
    vi.mocked(useCustomTeams).mockReturnValue({
      teams: [makeTeam("ct_away", "Away"), makeTeam("ct_home", "Home")] as any,
      loading: false,
      createTeam: vi.fn(),
      updateTeam: vi.fn(),
      deleteTeam: vi.fn(),
      refresh: vi.fn(),
    });

    const user = userEvent.setup();
    renderPage();
    // Click "Away" managed radio to show the starter pitcher selector
    const awayRadio = screen.getByRole("radio", { name: /away/i });
    await user.click(awayRadio);
    expect(screen.getByTestId("starting-pitcher-select")).toBeInTheDocument();
  });

  it("shows 'create more teams' error when exactly one custom team exists", async () => {
    const { useCustomTeams } = await import("@shared/hooks/useCustomTeams");
    vi.mocked(useCustomTeams).mockReturnValue({
      teams: [
        {
          id: "ct_solo",
          name: "Solo Team",
          city: "",
          abbreviation: "SOL",
          roster: { lineup: [], pitchers: [], bench: [] },
        },
      ] as any,
      loading: false,
      createTeam: vi.fn(),
      updateTeam: vi.fn(),
      deleteTeam: vi.fn(),
      refresh: vi.fn(),
    });

    const user = userEvent.setup();
    renderPage();

    await act(async () => {
      await user.click(screen.getByTestId("play-ball-button"));
    });

    expect(mockOnStartGame).not.toHaveBeenCalled();
    expect(screen.getByTestId("team-validation-error")).toHaveTextContent(
      /create at least two custom teams/i,
    );
  });

  it("self-matchup is blocked — shows validation error when home and away teams are the same", async () => {
    const { useCustomTeams } = await import("@shared/hooks/useCustomTeams");
    const makeValidTeam = (id: string, name: string) => ({
      id,
      name,
      city: "",
      abbreviation: name.slice(0, 3).toUpperCase(),
      roster: {
        lineup: [
          {
            id: `${id}-p1`,
            name: "A",
            position: "C",
            batting: { contact: 60, power: 60, speed: 60 },
          },
          {
            id: `${id}-p2`,
            name: "B",
            position: "1B",
            batting: { contact: 60, power: 60, speed: 60 },
          },
          {
            id: `${id}-p3`,
            name: "C",
            position: "2B",
            batting: { contact: 60, power: 60, speed: 60 },
          },
          {
            id: `${id}-p4`,
            name: "D",
            position: "3B",
            batting: { contact: 60, power: 60, speed: 60 },
          },
          {
            id: `${id}-p5`,
            name: "E",
            position: "SS",
            batting: { contact: 60, power: 60, speed: 60 },
          },
          {
            id: `${id}-p6`,
            name: "F",
            position: "LF",
            batting: { contact: 60, power: 60, speed: 60 },
          },
          {
            id: `${id}-p7`,
            name: "G",
            position: "CF",
            batting: { contact: 60, power: 60, speed: 60 },
          },
          {
            id: `${id}-p8`,
            name: "H",
            position: "RF",
            batting: { contact: 60, power: 60, speed: 60 },
          },
          {
            id: `${id}-p9`,
            name: "I",
            position: "DH",
            batting: { contact: 60, power: 60, speed: 60 },
          },
        ],
        pitchers: [
          {
            id: `${id}-sp`,
            name: "Starter",
            role: "SP" as const,
            batting: { contact: 40, power: 40, speed: 40 },
            pitching: { velocity: 60, control: 60, movement: 60 },
          },
        ],
        bench: [],
      },
    });
    vi.mocked(useCustomTeams).mockReturnValue({
      teams: [makeValidTeam("ct_away", "Away Team"), makeValidTeam("ct_home", "Home Team")] as any,
      loading: false,
      createTeam: vi.fn(),
      updateTeam: vi.fn(),
      deleteTeam: vi.fn(),
      refresh: vi.fn(),
    });

    const user = userEvent.setup();
    renderPage();

    // Change the home select to match the away team (ct_away), creating a self-matchup.
    const homeSelect = screen.getByTestId("new-game-custom-home-team-select");
    await user.selectOptions(homeSelect, "ct_away");

    // Proactive inline warning appears immediately — before any submit attempt.
    expect(screen.getByTestId("team-validation-error")).toHaveTextContent(
      /away and home teams must be different/i,
    );
    // Play Ball is disabled proactively.
    expect(screen.getByTestId("play-ball-button")).toBeDisabled();
    expect(mockOnStartGame).not.toHaveBeenCalled();
  });

  it("self-matchup: warning clears and Play Ball re-enables when different teams are selected", async () => {
    const { useCustomTeams } = await import("@shared/hooks/useCustomTeams");
    const makeValidTeam = (id: string, name: string) => ({
      id,
      name,
      city: "",
      abbreviation: name.slice(0, 3).toUpperCase(),
      roster: {
        lineup: ["C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"].map((pos, i) => ({
          id: `${id}-p${i}`,
          name: String.fromCharCode(65 + i),
          position: pos,
          batting: { contact: 60, power: 60, speed: 60 },
        })),
        pitchers: [
          {
            id: `${id}-sp`,
            name: "Starter",
            role: "SP" as const,
            batting: { contact: 40, power: 40, speed: 40 },
            pitching: { velocity: 60, control: 60, movement: 60 },
          },
        ],
        bench: [],
      },
    });
    vi.mocked(useCustomTeams).mockReturnValue({
      teams: [makeValidTeam("ct_away", "Away Team"), makeValidTeam("ct_home", "Home Team")] as any,
      loading: false,
      createTeam: vi.fn(),
      updateTeam: vi.fn(),
      deleteTeam: vi.fn(),
      refresh: vi.fn(),
    });

    const user = userEvent.setup();
    renderPage();

    // Force same team → warning appears.
    const homeSelect = screen.getByTestId("new-game-custom-home-team-select");
    await user.selectOptions(homeSelect, "ct_away");
    expect(screen.getByTestId("team-validation-error")).toBeInTheDocument();
    expect(screen.getByTestId("play-ball-button")).toBeDisabled();

    // Switch home back to ct_home → warning clears, button re-enables.
    await user.selectOptions(homeSelect, "ct_home");
    expect(screen.queryByTestId("team-validation-error")).not.toBeInTheDocument();
    expect(screen.getByTestId("play-ball-button")).not.toBeDisabled();
  });

  it("managed team with no SP-eligible pitchers shows validation error", async () => {
    const { useCustomTeams } = await import("@shared/hooks/useCustomTeams");
    const POSITIONS = ["C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"];
    const makeTeamRpOnly = (id: string, name: string) => ({
      id,
      name,
      city: "",
      abbreviation: name.slice(0, 3).toUpperCase(),
      roster: {
        lineup: POSITIONS.map((pos, i) => ({
          id: `${id}-p${i}`,
          name: `Player${i}`,
          position: pos,
          batting: { contact: 60, power: 60, speed: 60 },
        })),
        // pitchingRole: "RP" makes this pitcher NOT SP-eligible.
        // getSpEligiblePitchers only includes pitchers with pitchingRole "SP", "SP/RP", or absent.
        pitchers: [
          {
            id: `${id}-rp`,
            name: "Reliever",
            role: "pitcher" as const,
            pitchingRole: "RP" as const,
            batting: { contact: 40, power: 40, speed: 40 },
            pitching: { velocity: 60, control: 60, movement: 60 },
          },
        ],
        bench: [],
      },
    });
    vi.mocked(useCustomTeams).mockReturnValue({
      teams: [
        makeTeamRpOnly("ct_away", "Away Team"),
        makeTeamRpOnly("ct_home", "Home Team"),
      ] as any,
      loading: false,
      createTeam: vi.fn(),
      updateTeam: vi.fn(),
      deleteTeam: vi.fn(),
      refresh: vi.fn(),
    });

    const user = userEvent.setup();
    renderPage();

    // Select "Away" as the managed team.
    const awayRadio = screen.getByRole("radio", { name: /away/i });
    await user.click(awayRadio);

    await act(async () => {
      await user.click(screen.getByTestId("play-ball-button"));
    });

    expect(mockOnStartGame).not.toHaveBeenCalled();
    expect(screen.getByTestId("team-validation-error")).toHaveTextContent(
      /no sp-eligible pitchers/i,
    );
  });

  it("calls generateFreshSeed on mount to auto-populate the seed input", () => {
    const { generateFreshSeed } = rngModule as any;
    renderPage();
    expect(generateFreshSeed).toHaveBeenCalled();
    const seedInput = screen.getByTestId("seed-input") as HTMLInputElement;
    // The seed input is pre-filled with the generated seed in base36
    expect(seedInput.value).toBe((0xdeadbeef).toString(36));
  });

  it("does not call getSeed — uses generateFreshSeed instead", () => {
    renderPage();
    // getSeed is no longer called on mount (replaced by generateFreshSeed)
    const { getSeed } = rngModule as any;
    expect(getSeed).not.toHaveBeenCalled();
  });
});
