import * as React from "react";

import type { PregameBoard } from "@blipit/scene3d/timeline/types";
import type { ContextValue, DecisionType, PlayEvent, State } from "@feat/gameplay/context/index";
import { GameContext } from "@feat/gameplay/context/index";
import { DEFAULT_MANAGER_DECISION_VALUES } from "@feat/gameplay/context/managerDecisionValues";
import { isFreeSpaceOpen, setFreeSpaceOpen } from "@feat/space/freeSpace";
import { theme } from "@shared/theme";
import { act, fireEvent, render, screen, within } from "@testing-library/react";
import { ThemeProvider } from "styled-components";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { dismissUnsaved, watchOpening } from "@storage/deviceSpace";
import { makeMatchupState, playGame } from "@test/helpers/broadcast";

import type { BoothLine } from "../../booth/types";
import { TV_SHOWS } from "../../booth/writer/phrases/promos";
import type { ClipView } from "../../director/Director";
import { buildPlayScript } from "../../timeline/buildScript";
import type { BroadcastOverlayProps, MoreItem } from "../props";
import { DEFAULT_BROADCAST_SETTINGS } from "../settings";
import BroadcastOverlay from ".";

const store = vi.hoisted(() => ({ getCareerStats: vi.fn(), getPlayerCareerPitching: vi.fn() }));
vi.mock("@feat/careerStats/storage/gameHistoryStore", () => ({
  GameHistoryStore: store,
  MIN_AB_FOR_AVG_LEADER: 20,
  MIN_OUTS_FOR_ERA_LEADER: 30,
}));
vi.mock("@shared/hooks/useTeamWithRoster", () => ({ useTeamWithRoster: () => null }));
vi.mock("@feat/gameplay/utils/announce", () => ({ playDecisionChime: vi.fn() }));

const look = (abbreviation: string, home: boolean) => ({
  primary: home ? "#e4572e" : "#0b5fa5",
  secondary: "#ffffff",
  home,
  abbreviation,
});

const manager = (managerMode = true): BroadcastOverlayProps["manager"] => ({
  controls: {
    managerMode,
    strategy: "balanced",
    managedTeam: 0,
    teams: ["Harbor Kites", "Mesa Foxes"],
    notifPermission: "granted",
    gameStarted: true,
    onManagerModeChange: vi.fn(),
    onStrategyChange: vi.fn(),
    onManagedTeamChange: vi.fn(),
    onRequestNotifPermission: vi.fn(),
  },
  tuning: { values: DEFAULT_MANAGER_DECISION_VALUES, onChange: vi.fn(), onReset: vi.fn() },
});

const setup = (
  state: Partial<ContextValue> = {},
  overrides: Partial<BroadcastOverlayProps> = {},
) => {
  const dispatch = vi.fn();
  const props: BroadcastOverlayProps = {
    teams: [look("HBK", false), look("MSA", true)],
    revealed: null,
    thrown: null,
    settings: DEFAULT_BROADCAST_SETTINGS,
    onSettingsChange: vi.fn(),
    playback: {
      paused: false,
      onPausedChange: vi.fn(),
      onSkip: vi.fn(),
      onReplay: vi.fn(),
      pregame: null,
      unfolding: false,
    },
    replay: null,
    highlights: null,
    onWatchHighlights: null,
    fullscreen: { active: false, onToggle: vi.fn() },
    floating: null,
    picture: { autoLevel: "medium", size: () => null, onResetView: vi.fn() },
    alerts: { volume: 0.5, onVolumeChange: vi.fn(), onToggleMute: vi.fn() },
    voice: { kind: "device", reason: null },
    manager: manager(),
    caption: null,
    reducedMotion: false,
    ...overrides,
  };
  const ui = (nextState: Partial<ContextValue>, nextProps: Partial<BroadcastOverlayProps>) => (
    <ThemeProvider theme={theme}>
      <GameContext.Provider
        value={{ ...makeMatchupState(), log: [], dispatchLog: vi.fn(), dispatch, ...nextState }}
      >
        <BroadcastOverlay {...props} {...nextProps} />
      </GameContext.Provider>
    </ThemeProvider>
  );
  const view = render(ui(state, {}));
  return {
    dispatch,
    props,
    update: (nextState: Partial<ContextValue>, nextProps: Partial<BroadcastOverlayProps> = {}) =>
      view.rerender(ui(nextState, nextProps)),
  };
};

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole("button", { name }));
const graphicKind = () => screen.queryByTestId("broadcast-graphic")?.dataset.kind ?? null;

beforeEach(() => {
  vi.useFakeTimers();
  // Still reading, unless a test says otherwise.
  store.getCareerStats.mockReturnValue(new Promise(() => {}));
  store.getPlayerCareerPitching.mockResolvedValue([]);
});
afterEach(() => {
  Object.defineProperty(document, "hidden", { value: false, configurable: true });
  vi.useRealTimers();
});

describe("on a full device", () => {
  afterEach(dismissUnsaved);
  const full = new DOMException("Encountered full disk", "QuotaExceededError");

  it("says so on the picture only where it covers the note above the game", async () => {
    await watchOpening(() => Promise.reject(full)).catch(() => undefined);
    const { props, update } = setup();
    const tag = () => screen.queryByRole("button", { name: /device full/ });
    expect(tag()).not.toBeInTheDocument();
    update({}, { fullscreen: { ...props.fullscreen, active: true } });
    fireEvent.click(tag()!);
    expect(isFreeSpaceOpen()).toBe(true);
    setFreeSpaceOpen(false);
  });
});

it("has no way to change the time of day during a game", () => {
  setup({ timeOfDay: "night" });
  for (const name of ["Broadcast settings", "Manager", "More"]) {
    press(name);
    expect(screen.queryByText(/time of day|sunset/i)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/time of day|sunset/i)).not.toBeInTheDocument();
    press(new RegExp(`^close ${name}`, "i"));
  }
});

describe("scorebug", () => {
  it("shows a pitch's speed before its outcome, and nothing where none was measured", () => {
    const pitch = playGame(3).events.find((e) => e.kind === "pitch" && e.outcome === "in_play")!;
    const measured = {
      ...pitch,
      after: {
        ...pitch.after,
        atBatPitches: pitch.after.atBatPitches!.map((one) => ({
          ...one,
          reading: { pitch: "changeup" as const, milesPerHour: 84 },
        })),
      },
    };
    const { update } = setup(pitch.before, { thrown: measured });
    expect(screen.getByTestId("bug-pitch")).toHaveTextContent("Last pitch: 84 mph Changeup");
    expect(graphicKind()).not.toBe("play");
    update(pitch.before, { thrown: pitch });
    expect(screen.queryByTestId("bug-pitch")).not.toBeInTheDocument();
  });

  it("shows the whole situation and names the runners on request", () => {
    const { lineupOrder } = makeMatchupState();
    setup({
      score: [12, 10],
      inning: 11,
      balls: 3,
      strikes: 2,
      outs: 2,
      baseLayout: [1, 1, 1],
      baseRunnerIds: [lineupOrder[0][0], lineupOrder[0][1], lineupOrder[0][2]],
      pitcherPitchCount: [0, 104],
    });
    expect(screen.getByTestId("bug-score-0")).toHaveTextContent("12");
    expect(screen.getByTestId("bug-score-1")).toHaveTextContent("10");
    expect(screen.getByTestId("bug-inning")).toHaveTextContent("11");
    expect(screen.getByTestId("bug-count")).toHaveTextContent("3-2");
    expect(screen.getByTestId("bug-outs")).toHaveAttribute("data-outs", "2");
    expect(screen.getByTestId("bug-pitch-count")).toHaveTextContent("104");
    for (const base of [1, 2, 3]) {
      expect(screen.getByTestId(`bug-base-${base}`)).toHaveAttribute("data-occupied", "true");
    }
    press("Show runner names");
    expect(within(screen.getByTestId("bug-runners")).getAllByRole("listitem")).toHaveLength(3);
  });

  it("stays on screen during replays", () => {
    const replay = {
      position: 0.4,
      onSeek: vi.fn(),
      rate: 1,
      onRateChange: vi.fn(),
      onExit: vi.fn(),
    };
    setup({}, { replay });
    expect(screen.getByTestId("broadcast-scorebug")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Replay position"), { target: { value: "75" } });
    expect(replay.onSeek).toHaveBeenCalledWith(0.75);
    fireEvent.change(screen.getByLabelText("Replay speed"), { target: { value: "0.25" } });
    expect(replay.onRateChange).toHaveBeenCalledWith(0.25);
    press("Live");
    expect(replay.onExit).toHaveBeenCalled();
  });
});

describe("graphics", () => {
  const { events } = playGame(2);
  const ender = events.find(
    (e) => e.kind === "pitch" && e.endsHalf && !e.endsGame && e.result !== null,
  ) as PlayEvent;

  it("runs the play, the line score and who is due up in order", () => {
    setup(ender.after, { revealed: ender });
    expect(graphicKind()).toBe("play");
    expect(screen.getByTestId("bug-outs")).toHaveAttribute("data-outs", "3");
    act(() => vi.advanceTimersByTime(7100));
    expect(graphicKind()).toBe("inning");
    expect(screen.getByTestId("bug-outs")).toHaveAttribute("data-outs", "0");
    act(() => vi.advanceTimersByTime(7100));
    expect(graphicKind()).toBe("due");
    act(() => vi.advanceTimersByTime(6100));
    expect(graphicKind()).toBeNull();
  });

  it("does not introduce the next hitter until the last one has reached first", () => {
    const walk = events.find(
      (e) => e.kind === "pitch" && e.result === "walk" && !e.endsGame,
    ) as PlayEvent;
    const { update, props } = setup(walk.after, { revealed: walk });
    const walking = { revealed: walk, playback: { ...props.playback, unfolding: true } };
    update(walk.after, walking);
    expect(graphicKind()).toBe("play");
    act(() => vi.advanceTimersByTime(8000));
    expect(graphicKind()).toBeNull();
    update(walk.after, { revealed: walk });
    expect(graphicKind()).toBe("matchup");
  });

  it("holds the graphic while paused", () => {
    const { update, props } = setup(ender.after, { revealed: ender });
    const paused = { revealed: ender, playback: { ...props.playback, paused: true } };
    act(() => vi.advanceTimersByTime(1000));
    update(ender.after, paused);
    act(() => vi.advanceTimersByTime(60_000));
    expect(graphicKind()).toBe("play");
    update(ender.after, { revealed: ender });
    act(() => vi.advanceTimersByTime(6100));
    expect(graphicKind()).toBe("inning");
  });

  it("drops filler at fast pacing and everything at instant", () => {
    const settings = { ...DEFAULT_BROADCAST_SETTINGS, pacing: "instant" as const };
    const { update } = setup(ender.after, { revealed: ender, settings });
    expect(graphicKind()).toBeNull();
    const pitch = events.find((e) => e.kind === "pitch" && e.result === null)!;
    update(pitch.after, { revealed: pitch, settings: { ...settings, pacing: "fast" } });
    expect(graphicKind()).toBeNull();
    update(pitch.after, { revealed: pitch, settings: { ...settings, pacing: "realistic" } });
    expect(graphicKind()).toBe("pitch");
  });
});

describe("opening", () => {
  const card = () => screen.getByTestId("broadcast-graphic");
  const batting = { atBats: 200, hits: 57, homers: 12, rbi: 31 };

  const showing = (board: PregameBoard | null) => ({
    playback: { ...playback(), pregame: { t: 0, board } },
  });
  const playback = () => ({
    paused: false,
    onPausedChange: vi.fn(),
    onSkip: vi.fn(),
    onReplay: null,
    pregame: null,
    unfolding: false,
  });

  it("presents the teams and both lineups, then the first hitter once the first play is on", async () => {
    const start = makeMatchupState();
    const leadoff = start.lineupOrder[0][0];
    store.getCareerStats.mockResolvedValue({ [leadoff]: batting });
    store.getPlayerCareerPitching.mockImplementation((id: string) =>
      Promise.resolve([
        { gameId: "earlier", outsPitched: 54, earnedRuns: 6 },
        { gameId: "this", outsPitched: 27, earnedRuns: 90, id },
      ]),
    );
    const state = { ...start, gameInstanceId: "this" };
    const { update } = setup(state, { playback: { ...playback(), onSkip: null } });
    await act(async () => {});
    expect(store.getCareerStats).toHaveBeenCalledWith(expect.arrayContaining([leadoff]), {
      excludeGameId: "this",
    });
    // The voices are still on their way: nothing may be used up before anyone is on the air.
    act(() => vi.advanceTimersByTime(20_000));
    expect(graphicKind()).toBeNull();
    update(state, showing(null));
    expect(graphicKind()).toBeNull();
    update(state, showing({ kind: "title" }));
    expect(graphicKind()).toBe("title");
    expect(card()).toHaveTextContent("Harbor Kites");
    expect(card()).toHaveTextContent("Mesa Foxes");
    expect(card()).toHaveTextContent("Career 3.00 ERA");
    // It stays until the announcers are done with it.
    act(() => vi.advanceTimersByTime(60_000));
    expect(graphicKind()).toBe("title");
    for (const team of [0, 1] as const) {
      update(state, showing({ kind: "lineup", team, page: 1 }));
      expect(graphicKind()).toBe("lineup");
      expect(card()).toHaveTextContent(["HBK", "MSA"][team]);
      expect(within(card()).getAllByRole("listitem")).toHaveLength(9);
      expect(within(card()).getByRole("list")).toHaveAttribute("data-reading", "1");
    }
    update(state, showing(null));
    expect(graphicKind()).toBeNull();
    update(state, { playback: playback() });
    expect(graphicKind()).toBe("career");
    expect(card()).toHaveTextContent("Career .285, 12 HR, 31 RBI");
    act(() => vi.advanceTimersByTime(6100));
    expect(graphicKind()).toBeNull();
  });

  it("leaves out averages over a handful of at-bats", async () => {
    const start = makeMatchupState();
    store.getCareerStats.mockResolvedValue({
      [start.lineupOrder[0][0]]: { ...batting, atBats: 19 },
    });
    setup(start);
    await act(async () => {});
    expect(graphicKind()).toBeNull();
  });

  it("does not open a game that is already under way, or repeat itself", () => {
    const { update } = setup({ pitcherPitchCount: [0, 1], strikes: 1 });
    expect(graphicKind()).toBeNull();
    update({ inning: 4 });
    expect(graphicKind()).toBeNull();
  });

  it("shows a manager's move, then goes on with the new player in the lineup", () => {
    const start = makeMatchupState();
    const [out] = start.lineupOrder[0];
    const [sub] = start.rosterBench[0];
    const after = {
      ...start,
      lineupOrder: [[sub, ...start.lineupOrder[0].slice(1)], start.lineupOrder[1]] as [
        string[],
        string[],
      ],
      playerOverrides: [{ [sub]: { nickname: "Leo Walsh" } }, {}] as State["playerOverrides"],
    };
    const lineup = showing({ kind: "lineup", team: 0, page: 0 });
    const { update } = setup(start, lineup);
    expect(card()).not.toHaveTextContent("Walsh");
    const move = { kind: "pinch_hitter", seq: 1, team: 0, inId: sub, outId: out };
    const revealed = { ...move, before: start, after } as unknown as PlayEvent;
    update(after, { ...lineup, revealed });
    expect(graphicKind()).toBe("roster");
    act(() => vi.advanceTimersByTime(6100));
    expect(graphicKind()).toBe("lineup");
    expect(card()).toHaveTextContent("Walsh");
  });

  it("keeps career numbers for after a decision, and changes a matchup in place", async () => {
    const { events } = playGame(2);
    const play = events.find(
      (e) =>
        e.kind === "pitch" &&
        e.result !== null &&
        !e.endsHalf &&
        e.inning === 1 &&
        e.after.atBat === 0,
    ) as PlayEvent;
    let read = (_: unknown) => {};
    store.getCareerStats.mockReturnValue(new Promise((resolve) => (read = resolve)));
    const { update } = setup(play.after, { revealed: play });
    act(() => vi.advanceTimersByTime(7100));
    expect(graphicKind()).toBe("matchup");
    act(() => vi.advanceTimersByTime(3000));
    const { lineupOrder, batterIndex } = play.after;
    await act(async () => read({ [lineupOrder[0][batterIndex[0]]]: batting }));
    expect(graphicKind()).toBe("career");
    update({ ...play.after, pendingDecision: { kind: "bunt" } }, { revealed: play });
    expect(graphicKind()).toBeNull();
    act(() => vi.advanceTimersByTime(9000));
    update(play.after, { revealed: play });
    expect(graphicKind()).toBe("career");
    act(() => vi.advanceTimersByTime(3100));
    expect(graphicKind()).toBeNull();
  });

  it("reads careers once, whoever is on the mound", async () => {
    const start = makeMatchupState();
    const { update } = setup(start);
    const reads = store.getCareerStats.mock.calls.length;
    const [starter] = start.rosterPitchers[1];
    update({ ...start, activePitcherIdx: [0, 1], substitutedOut: [[], [starter]] });
    await act(async () => {});
    expect(store.getCareerStats).toHaveBeenCalledTimes(reads);
  });

  it("goes on without career numbers when they cannot be read", async () => {
    store.getCareerStats.mockRejectedValue(new Error("no database"));
    setup({}, showing({ kind: "title" }));
    await act(async () => {});
    expect(graphicKind()).toBe("title");
  });
});

describe("manager decisions", () => {
  const steal = { base: 0, successPct: 74 } as const;
  const candidates = [
    { id: "b1", name: "Gus Hale", position: "LF", contactMod: 1, powerMod: 2 },
  ] as Extract<DecisionType, { kind: "pinch_hitter" }>["candidates"];

  it.each<[DecisionType, string, { type: string; payload?: unknown }]>([
    [{ kind: "steal", ...steal }, "Yes, steal!", { type: "steal_attempt", payload: steal }],
    [{ kind: "bunt" }, "Yes, bunt!", { type: "bunt_attempt", payload: { strategy: "balanced" } }],
    [{ kind: "count30" }, "Swing away", { type: "set_one_pitch_modifier", payload: "swing" }],
    [{ kind: "count02" }, "Normal swing", { type: "set_one_pitch_modifier", payload: "normal" }],
    [{ kind: "ibb" }, "Yes, walk them", { type: "intentional_walk" }],
    [{ kind: "ibb_or_steal", ...steal }, "Skip", { type: "skip_decision" }],
    [
      { kind: "defensive_shift" },
      "Normal Alignment",
      { type: "set_defensive_shift", payload: false },
    ],
    [
      { kind: "pinch_hitter", candidates, teamIdx: 0, lineupIdx: 3 },
      "Send up pinch hitter",
      {
        type: "make_substitution",
        payload: { teamIdx: 0, kind: "batter", lineupIdx: 3, benchPlayerId: "b1" },
      },
    ],
  ])("answers %j inside the broadcast", (pendingDecision, button, action) => {
    const { dispatch } = setup(
      { pendingDecision },
      { fullscreen: { active: true, onToggle: vi.fn() } },
    );
    press(button);
    expect(dispatch).toHaveBeenCalledWith(action);
  });

  it("times out only while the decision can be seen", () => {
    const pendingDecision: DecisionType = { kind: "bunt" };
    const { dispatch, update, props } = setup({ pendingDecision });
    update({ pendingDecision }, { playback: { ...props.playback, paused: true } });
    act(() => vi.advanceTimersByTime(30_000));
    update({ pendingDecision });
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    act(() => vi.advanceTimersByTime(30_000));
    expect(dispatch).not.toHaveBeenCalled();
    Object.defineProperty(document, "hidden", { value: false, configurable: true });
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    act(() => vi.advanceTimersByTime(11_000));
    expect(dispatch).toHaveBeenCalledWith({ type: "skip_decision" });
  });

  it("moves focus to a new decision and gives it back", () => {
    const pendingDecision: DecisionType = { kind: "bunt" };
    const { update } = setup({ pendingDecision: null });
    const replayButton = screen.getByRole("button", { name: "Replay the last play" });
    replayButton.focus();
    update({ pendingDecision });
    expect(screen.getByRole("group", { name: "Manager decision" })).toHaveFocus();
    expect(screen.getByRole("alert")).toHaveTextContent("Manager decision needed.");
    update({ pendingDecision: null });
    expect(replayButton).toHaveFocus();
  });

  it("does not take focus from something else on the page", () => {
    const outside = document.body.appendChild(document.createElement("input"));
    const { update } = setup({ pendingDecision: null });
    outside.focus();
    update({ pendingDecision: { kind: "bunt" } });
    expect(outside).toHaveFocus();
    outside.remove();
  });

  it("substitutes a pitcher from the manager panel", () => {
    const { dispatch } = setup();
    press("Manager");
    press("Substitution");
    press("Change Pitcher");
    expect(dispatch).toHaveBeenCalledWith({
      type: "make_substitution",
      payload: { teamIdx: 0, strategy: "balanced", kind: "pitcher", pitcherIdx: 1 },
    });
  });

  it.each([
    ["returns to a waiting decision after a change", false],
    ["leaves the panel open for more changes while paused", true],
  ])("%s", (_, paused) => {
    const pendingDecision: DecisionType = { kind: "bunt" };
    const { props, update } = setup({ pendingDecision });
    update({ pendingDecision }, { playback: { ...props.playback, paused } });
    press("Manager");
    press("Substitution");
    press("Change Pitcher");
    const decision = screen.getByRole("group", { name: "Manager decision" });
    if (paused) expect(decision).not.toHaveFocus();
    else expect(decision).toHaveFocus();
  });

  it("offers only AI tuning in spectator games", () => {
    const { controls: _none, tuning } = manager();
    setup(
      { pendingDecision: { kind: "bunt" } },
      { manager: { controls: null, tuning: { ...tuning, spectatorMode: true } } },
    );
    expect(screen.queryByTestId("manager-decision-panel")).toBeNull();
    press("Simulation");
    expect(screen.getByTestId("manager-decision-tuning-toggle")).toBeInTheDocument();
    expect(screen.queryByTestId("manager-mode-toggle")).toBeNull();
  });
});

describe("controls", () => {
  it("runs the transport from buttons and keys", () => {
    const { props } = setup();
    press("Pause");
    fireEvent.keyDown(document.body, { key: "k" });
    expect(props.playback.onPausedChange).toHaveBeenCalledTimes(2);
    fireEvent.keyDown(document.body, { key: "N" });
    expect(props.playback.onSkip).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.body, { key: "r" });
    expect(props.playback.onReplay).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.body, { key: "f" });
    expect(props.fullscreen.onToggle).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.body, { key: "c" });
    expect(props.onSettingsChange).toHaveBeenCalledWith({ camera: "center_field" });
  });

  it("ignores keys with modifiers, in form fields and when turned off", () => {
    const { props, update } = setup();
    fireEvent.keyDown(document.body, { key: "k", ctrlKey: true });
    fireEvent.keyDown(screen.getByLabelText("Camera"), { key: "k" });
    update({}, { settings: { ...DEFAULT_BROADCAST_SETTINGS, shortcuts: false } });
    fireEvent.keyDown(document.body, { key: "k" });
    expect(props.playback.onPausedChange).not.toHaveBeenCalled();
  });

  it("changes sound, picture and commentary, and closes with Escape", () => {
    const { props } = setup();
    press("Broadcast settings");
    const panel = within(screen.getByTestId("broadcast-settings"));
    fireEvent.change(panel.getByLabelText("Crowd volume"), { target: { value: "35" } });
    expect(props.onSettingsChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ volumes: expect.objectContaining({ crowd: 0.35 }) }),
    );
    fireEvent.click(panel.getByRole("button", { name: "Mute commentary" }));
    expect(props.onSettingsChange).toHaveBeenLastCalledWith({
      muted: { ...DEFAULT_BROADCAST_SETTINGS.muted, booth: true },
    });
    fireEvent.change(panel.getByLabelText("Announcers"), { target: { value: "radio" } });
    expect(props.onSettingsChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ commentary: "radio" }),
    );
    fireEvent.click(panel.getByLabelText("Captions"));
    expect(props.onSettingsChange).toHaveBeenLastCalledWith({ captions: true });
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(screen.queryByTestId("broadcast-settings")).toBeNull();
  });

  it("turns the announcers off without losing the choice of radio", () => {
    const settings = { ...DEFAULT_BROADCAST_SETTINGS, commentary: "radio" as const };
    const { props } = setup({}, { settings });
    press("Broadcast settings");
    fireEvent.change(screen.getByLabelText("Announcers"), { target: { value: "off" } });
    expect(props.onSettingsChange).toHaveBeenLastCalledWith({
      muted: { ...settings.muted, booth: true },
    });
  });

  it("mentions keyboard shortcuts only once there is a keyboard, and says what they do", () => {
    const touchOnly = { matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() };
    const media = vi
      .spyOn(window, "matchMedia")
      .mockReturnValue(touchOnly as unknown as MediaQueryList);
    setup();
    press("Broadcast settings");
    expect(screen.queryByLabelText("Keyboard shortcuts")).toBeNull();
    fireEvent.keyDown(document.body, { key: "x" });
    expect(screen.getByLabelText("Keyboard shortcuts")).toBeChecked();
    expect(screen.getByText("Change camera")).toBeInTheDocument();
    media.mockRestore();
  });

  it("moves focus into an opened panel and back to its button", () => {
    setup();
    const opener = screen.getByRole("button", { name: "Broadcast settings" });
    opener.focus();
    fireEvent.click(opener);
    const close = screen.getByRole("button", { name: "Close broadcast settings" });
    expect(close).toHaveFocus();
    fireEvent.click(close);
    expect(opener).toHaveFocus();
  });

  it("captions the booth when asked", () => {
    const caption = {
      speaker: "color" as const,
      text: "He sat on that one.",
      energy: "calm" as const,
      priority: 1,
    };
    const { update } = setup({}, { caption });
    expect(screen.queryByTestId("broadcast-caption")).toBeNull();
    update({}, { caption, settings: { ...DEFAULT_BROADCAST_SETTINGS, captions: true } });
    expect(screen.getByTestId("broadcast-caption")).toHaveTextContent("JimHe sat on that one.");
  });
});

describe("extras", () => {
  const action = (onPress: (() => void) | null): MoreItem => ({
    kind: "action",
    id: "photo",
    icon: "expand",
    label: "Take a photo",
    note: "Pauses the game",
    onPress,
  });

  it("always offers ways to watch, after everything else", () => {
    setup({}, { more: [action(vi.fn())] });
    press("More");
    const rows = screen.getAllByRole("listitem").map((row) => row.textContent);
    expect(rows).toEqual([
      expect.stringContaining("Take a photo"),
      expect.stringContaining("Watch from"),
    ]);
  });

  it("closes the list, then does what was asked", () => {
    const onPress = vi.fn();
    setup({}, { more: [action(onPress)] });
    press("More");
    press(/Take a photo/);
    expect(onPress).toHaveBeenCalledOnce();
    expect(screen.queryByTestId("broadcast-more")).toBeNull();
  });

  it("keeps one that can't be used now in the list", () => {
    setup({}, { more: [action(null)] });
    press("More");
    expect(screen.getByRole("button", { name: /Take a photo/ })).toBeDisabled();
  });

  const watchFrom = (value: string) =>
    fireEvent.change(screen.getByRole("combobox", { name: "Watch from" }), { target: { value } });

  it("stays open while a choice is changed", () => {
    const onSettingsChange = vi.fn();
    setup({}, { onSettingsChange });
    press("More");
    watchFrom("radio");
    expect(onSettingsChange).toHaveBeenCalledWith(expect.objectContaining({ watching: "radio" }));
    expect(screen.getByTestId("broadcast-more")).toBeInTheDocument();
  });

  it("goes on to the seats when a seat is chosen", () => {
    setup();
    press("More");
    watchFrom("seat");
    expect(screen.getByTestId("seat-picker")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close seat map" })).toHaveFocus();
  });

  it("goes on to the people when a player or umpire is chosen", () => {
    setup();
    press("More");
    watchFrom("eyes");
    expect(screen.getByTestId("eyes-picker")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Close whose eyes" })).toHaveFocus();
  });

  it("leaves a waiting decision answerable while the list is open", () => {
    const pendingDecision: DecisionType = { kind: "bunt" };
    setup({ pendingDecision }, { more: [action(vi.fn())] });
    press("More");
    expect(screen.getByTestId("manager-decision-panel")).toBeInTheDocument();
    expect(screen.getByTestId("broadcast-more")).toBeInTheDocument();
  });
});

describe("through somebody's eyes", () => {
  const settings: BroadcastOverlayProps["settings"] = {
    ...DEFAULT_BROADCAST_SETTINGS,
    watching: "eyes",
    eyes: { kind: "role", role: "C" },
  };
  const eyes = () => ({
    onCover: vi.fn(),
    choice: { kind: "role", role: "C" } as const,
    onAttempt: vi.fn<(tried: () => void) => () => void>(() => () => {}),
  });

  it("leads whoever tries to look around to a seat, with the seat map open", () => {
    const view = eyes();
    const { props } = setup({}, { settings, eyes: view });
    act(() => view.onAttempt.mock.lastCall![0]());
    expect(screen.getByTestId("eyes-locked")).toHaveTextContent("take a seat");
    press("Take a seat");
    expect(props.onSettingsChange).toHaveBeenLastCalledWith(
      expect.objectContaining({ watching: "seat" }),
    );
    expect(screen.getByTestId("seat-picker")).toBeInTheDocument();
  });

  it("opens the list of people, clear of the picture, and goes to the next with C", () => {
    const view = eyes();
    const { props } = setup({}, { settings, eyes: view });
    press("Change person");
    expect(screen.getByTestId("eyes-picker")).toBeInTheDocument();
    expect(view.onCover).toHaveBeenLastCalledWith(true);
    press("Pitcher");
    expect(props.onSettingsChange).toHaveBeenLastCalledWith({
      eyes: { kind: "role", role: "P" },
    });
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(view.onCover).toHaveBeenLastCalledWith(false);
    fireEvent.keyDown(document.body, { key: "c" });
    expect(props.onSettingsChange).toHaveBeenLastCalledWith({
      eyes: { kind: "role", role: "ump_plate" },
    });
  });

  it("answers manager decisions, with nothing in their way", () => {
    const { dispatch } = setup({ pendingDecision: { kind: "bunt" } }, { settings, eyes: eyes() });
    expect(screen.queryByTestId("broadcast-eyes")).toBeNull();
    const decision = screen.getByTestId("manager-decision-panel");
    fireEvent.click(within(decision).getAllByRole("button").at(-1)!);
    expect(dispatch).toHaveBeenCalled();
  });

  it("steps aside for a replay", () => {
    const { update } = setup({}, { settings, eyes: eyes() });
    expect(screen.getByTestId("broadcast-eyes")).toBeInTheDocument();
    const replay = {
      position: 0,
      onSeek: vi.fn(),
      rate: 1,
      onRateChange: vi.fn(),
      onExit: vi.fn(),
    };
    update({}, { settings, eyes: eyes(), replay });
    expect(screen.queryByTestId("broadcast-eyes")).toBeNull();
  });
});

describe("final card", () => {
  const { events, final } = playGame(5);

  it("waits for the last play's graphic, then can be hidden", () => {
    const onNewGame = vi.fn();
    setup(final, { revealed: events[events.length - 1], onNewGame });
    expect(screen.queryByTestId("broadcast-final")).toBeNull();
    act(() => vi.advanceTimersByTime(9100));
    act(() => vi.advanceTimersByTime(9100));
    expect(screen.getByTestId("broadcast-final")).toHaveTextContent(/win, \d+-\d+/);
    press("New game");
    expect(onNewGame).toHaveBeenCalled();
    press("Hide");
    expect(screen.queryByTestId("broadcast-final")).toBeNull();
  });
});

describe("highlights", () => {
  const { events, final } = playGame(42);
  const homer = events.find((event) => event.kind === "pitch" && event.runs > 0)!;
  const clip = (patch: Partial<ClipView> = {}): ClipView => ({
    kind: "highlights",
    script: buildPlayScript(homer, { stage: null, pacing: "realistic" }),
    index: 1,
    count: 6,
    cover: "open",
    revealed: false,
    ...patch,
  });
  const controls = (patch: Partial<ClipView> = {}) => ({
    clip: clip(patch),
    partial: false,
    onNext: vi.fn(),
    onPrevious: vi.fn(),
    onExit: vi.fn(),
  });
  const shownScore = () =>
    [0, 1].map((i) => Number(screen.getByTestId(`bug-score-${i}`).textContent));

  it("are offered on the final card, unless nothing was seen", () => {
    const onWatchHighlights = vi.fn();
    const { update } = setup(final, { onWatchHighlights });
    press("Watch highlights");
    expect(onWatchHighlights).toHaveBeenCalledOnce();
    update(final, { onWatchHighlights: null });
    expect(screen.getByTestId("broadcast-final")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Watch highlights" })).toBeNull();
  });

  it("show the score and inning as they stood, then as the play left them", () => {
    const { update } = setup(final, { highlights: controls() });
    expect(shownScore()).toEqual(homer.before.score);
    const caption = screen.getByTestId("highlight-caption");
    expect(caption).toHaveTextContent(`of the ${homer.inning}`);
    // The pitch has not been thrown yet.
    expect(caption).toHaveTextContent(/batting$/);
    expect(caption.querySelector("strong")).toBeNull();
    expect(screen.getByTestId("highlights-tag")).toBeInTheDocument();
    expect(screen.queryByTestId("broadcast-final")).toBeNull();
    update(final, { highlights: controls({ revealed: true }) });
    expect(shownScore()).toEqual(homer.after.score);
    expect(caption.querySelector("strong")).not.toBeNull();
    update(final, { highlights: null });
    expect(shownScore()).toEqual(final.score);
    expect(screen.getByTestId("broadcast-final")).toBeInTheDocument();
  });

  it("say when plays from before a reload are missing", () => {
    setup(final, { highlights: { ...controls(), partial: true } });
    expect(screen.getByTestId("highlights-tag")).toHaveTextContent("since you came back");
  });

  it("hand the keyboard back to the final card", () => {
    const onWatchHighlights = vi.fn();
    const { update } = setup(final, { highlights: controls(), onWatchHighlights });
    update(final, { highlights: null, onWatchHighlights });
    expect(screen.getByRole("button", { name: "Watch highlights" })).toHaveFocus();
  });

  it("ignore keys pressed in a dialog in front of them", () => {
    const highlights = controls();
    setup(final, { highlights });
    const dialog = document.createElement("dialog");
    dialog.setAttribute("open", "");
    document.body.append(dialog);
    fireEvent.keyDown(dialog, { key: "Escape" });
    dialog.remove();
    expect(highlights.onExit).not.toHaveBeenCalled();
  });

  it("can be stepped through and left by button or key", () => {
    const highlights = controls();
    setup(final, { highlights });
    expect(screen.getByRole("button", { name: "Next highlight" })).toHaveFocus();
    press("Next highlight");
    press("Previous highlight");
    press("Done");
    fireEvent.keyDown(document.body, { key: "n" });
    fireEvent.keyDown(document.body, { key: "Escape" });
    expect(highlights.onNext).toHaveBeenCalledTimes(2);
    expect(highlights.onPrevious).toHaveBeenCalledOnce();
    expect(highlights.onExit).toHaveBeenCalledTimes(2);
  });
});

describe("a replay the broadcast shows by itself", () => {
  it("is labelled, and leaves the controls where they are", () => {
    const { update } = setup();
    expect(screen.queryByTestId("replay-tag")).toBeNull();
    update({}, { autoReplay: true });
    expect(screen.getByTestId("replay-tag").textContent).toBe("Replay");
    expect(screen.queryByTestId("replay-bar")).toBeNull();
    expect(screen.getByTestId("broadcast-transport")).toBeTruthy();
  });

  it("can be turned off in the settings", () => {
    const { props } = setup();
    press(/settings/i);
    fireEvent.click(screen.getByLabelText("Show replays automatically"));
    expect(props.onSettingsChange).toHaveBeenCalledWith({ replays: false });
  });

  it("keeps the final card away until it is over", () => {
    const { update } = setup({ gameOver: true }, { autoReplay: true });
    update({ gameOver: true }, { autoReplay: true });
    expect(screen.queryByTestId("broadcast-final")).toBeNull();
  });
});

describe("the station's logo", () => {
  const logo = () => screen.queryByTestId("station-logo");
  const watching = (where: "tv" | "seat" | "radio" | "eyes") => ({
    settings: { ...DEFAULT_BROADCAST_SETTINGS, watching: where },
  });

  it("is on television only", () => {
    const { update } = setup({}, watching("tv"));
    expect(logo()).toBeInTheDocument();
    update({}, watching("seat"));
    expect(logo()).toBeNull();
    update({}, watching("radio"));
    expect(logo()).toBeNull();
    update({}, watching("eyes"));
    expect(logo()).toBeNull();
    update({}, { ...watching("tv"), picture: null });
    expect(logo()).toBeNull();
  });

  it("makes way for the buttons of free view while they show", () => {
    setup({}, { settings: { ...DEFAULT_BROADCAST_SETTINGS, camera: "free" } });
    expect(logo()).toBeNull();
    act(() => vi.advanceTimersByTime(8100));
    expect(logo()).toBeInTheDocument();
  });

  it("stays on a replay somebody asked for, whose controls leave the corner free", () => {
    const replay = {
      position: 0,
      rate: 0.5,
      onSeek: vi.fn(),
      onRateChange: vi.fn(),
      onExit: vi.fn(),
    };
    const { update } = setup();
    const makingWay = logo()!.className;
    update({}, { replay });
    expect(logo()!.className).not.toBe(makingWay);
  });

  it("leaves the corner to an open panel and to a manager decision", () => {
    const { update } = setup();
    press(/settings/i);
    expect(logo()).toBeNull();
    press(/close broadcast settings/i);
    expect(logo()).toBeInTheDocument();
    update({ pendingDecision: { kind: "bunt" } as DecisionType });
    expect(logo()).toBeNull();
  });
});

describe("the card for a show the announcers promote", () => {
  const caption: BoothLine = {
    speaker: "color",
    text: TV_SHOWS[0].lines[1],
    energy: "engaged",
    priority: 8,
  };
  const card = () => screen.queryByTestId("promo-card");

  it("is on television only", () => {
    const { props, update } = setup({}, { caption });
    expect(card()).toHaveTextContent("Infield Fly");
    for (const watching of ["seat", "eyes"] as const) {
      update({}, { settings: { ...props.settings, watching } });
      expect(card()).toBeNull();
    }
    update({}, { settings: { ...props.settings, watching: "radio" }, picture: null });
    expect(card()).toBeNull();
    // Television that has only its sound so far.
    update({}, { picture: null });
    expect(card()).toBeNull();
  });

  it("makes way for an open panel, a decision, a replay and the final card", () => {
    const { update } = setup({}, { caption });
    press("Broadcast settings");
    expect(card()).toBeNull();
    press("Close broadcast settings");
    expect(card()).toBeInTheDocument();
    update({}, { autoReplay: true });
    expect(card()).toBeNull();
    const byHand = { position: 0, rate: 0.5, onSeek: vi.fn(), onRateChange: vi.fn() };
    update({}, { replay: { ...byHand, onExit: vi.fn() } });
    expect(card()).toBeNull();
    update({ pendingDecision: { kind: "defensive_shift" } });
    expect(card()).toBeNull();
    update({ gameOver: true });
    expect(card()).toBeNull();
    update({});
    expect(card()).toBeInTheDocument();
  });

  it("stands still while the game is paused", () => {
    const { props, update } = setup({}, { caption });
    const moves = () => getComputedStyle(card()!).animation;
    expect(moves()).toMatch(/running/);
    update({}, { playback: { ...props.playback, paused: true } });
    expect(moves()).toMatch(/paused/);
  });

  it("moves down into the place of the controls while they are away, unless captions are there", () => {
    const { props, update } = setup({}, { caption });
    const row = () => getComputedStyle(card()!.parentElement!).gridRow;
    expect(row()).not.toMatch(/transport/);
    act(() => vi.advanceTimersByTime(60_000));
    expect(row()).toMatch(/lower.*transport/);
    update({}, { settings: { ...props.settings, captions: true } });
    expect(row()).not.toMatch(/transport/);
  });
});
