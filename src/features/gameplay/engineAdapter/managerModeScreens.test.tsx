import * as React from "react";

import type { Situation } from "@blipit/engine";
import DecisionPanel from "@feat/gameplay/components/DecisionPanel";
import * as notifications from "@feat/gameplay/components/DecisionPanel/notificationHelpers";
import Diamond from "@feat/gameplay/components/Diamond";
import PlayerStatsPanel from "@feat/gameplay/components/PlayerStatsPanel";
import type { ContextValue, DecisionType } from "@feat/gameplay/context/index";
import { GameProviderWrapper, useGameContext } from "@feat/gameplay/context/index";
import type { ManagerDecisionValues } from "@feat/gameplay/context/managerDecisionValues";
import { DEFAULT_MANAGER_DECISION_VALUES } from "@feat/gameplay/context/managerDecisionValues";
import type { NewEngine } from "@feat/gameplay/context/newEngine";
import { goOn, throwPitch, useIsNewEngineGame } from "@feat/gameplay/context/newEngine";
import { newEngine } from "@feat/gameplay/engineAdapter";
import type { Session } from "@feat/gameplay/engineAdapter/sessionType";
import { show } from "@feat/gameplay/engineAdapter/view";
import { usePitchDispatch } from "@feat/gameplay/hooks/usePitchDispatch";
import { playDecisionChime } from "@feat/gameplay/utils/announce";
import { act, cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeNewEngineTeams, WATCHING } from "@test/helpers/newEngine";

/*
 * Manager Mode's screens on the new engine, by number in the checklist of
 * _bmad-output/planning-artifacts/new-engine/prd.md. What the engine does with each answer is in
 * managerMode.test.ts; these check that the screens ask, wait, tell and answer as before.
 */

vi.mock("@feat/gameplay/utils/announce", () => ({
  announce: vi.fn(),
  playDecisionChime: vi.fn(),
}));
vi.mock("@shared/utils/logger", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@shared/utils/logger")>()),
  appLog: { log: vi.fn(), warn: vi.fn(), error: vi.fn() },
}));
vi.mock("@shared/hooks/useTeamWithRoster", () => ({ useTeamWithRoster: () => null }));

const EVERY_PROMPT: ManagerDecisionValues = {
  ...DEFAULT_MANAGER_DECISION_VALUES,
  stealMinOfferPct: 65,
  defensiveShiftEnabled: true,
};

/** The new engine, but its games start in a situation that would take long to come up by itself. */
const startingWith = (change: (now: Situation) => void): NewEngine => ({
  ...newEngine,
  start: (state, seed) => {
    const started = newEngine.act(newEngine.start(state, seed), throwPitch(WATCHING));
    const { running } = started.game as Session;
    const game = structuredClone(running.game);
    Object.assign(game.now, { inning: 1, batting: 0, outs: 0, balls: 0, strikes: 0 });
    Object.assign(game.now, { bases: [null, null, null], asked: ["met"] });
    change(game.now);
    const moved = { ...running, game };
    const session: Session = {
      running: moved,
      view: show(state, moved),
      closed: [],
      notes: [],
    };
    return session;
  },
});

type Settings = { managerMode: boolean; managedTeam: 0 | 1; decisionValues: ManagerDecisionValues };

/** The parts of the game page that Manager Mode touches, without the clock that throws pitches. */
const startScreens = (
  seed: number,
  settings: Partial<Settings> = {},
  situation?: (now: Situation) => void,
) => {
  const engine = situation ? startingWith(situation) : newEngine;
  let game!: ContextValue;
  let throwNext!: () => void;
  let isNew = false;

  const Screens: React.FunctionComponent<Partial<Settings>> = ({
    managerMode = true,
    managedTeam = 0,
    decisionValues = EVERY_PROMPT,
  }) => {
    game = useGameContext();
    isNew = useIsNewEngineGame();
    throwNext = usePitchDispatch({
      dispatch: game.dispatch,
      dispatchLog: game.dispatchLog,
      currentState: game,
      managerMode,
      managedTeam,
      strategy: "balanced",
      skipDecision: false,
      decisionValues,
    });
    return (
      <>
        {!managerMode && <Diamond />}
        {!managerMode && <PlayerStatsPanel activeTeam={0} />}
        {managerMode && <DecisionPanel strategy="balanced" />}
      </>
    );
  };
  const page = (now: Partial<Settings>) => (
    <GameProviderWrapper newEngine={engine}>
      <Screens {...now} />
    </GameProviderWrapper>
  );
  const { rerender } = render(page(settings));
  const teams = makeNewEngineTeams();
  for (const player of teams.playerOverrides.flatMap(Object.values)) player.speedMod = 20;
  act(() => game.dispatch({ type: "setTeams", payload: { ...teams, newEngineSeed: seed } }));
  expect(isNew).toBe(true);
  return {
    game: () => game,
    pitch: () => {
      // On screen this follows an answer once it is stored.
      act(() => game.dispatch(goOn()));
      act(() => throwNext());
    },
    dispatch: (action: Parameters<ContextValue["dispatch"]>[0]) => act(() => game.dispatch(action)),
    change: (now: Partial<Settings>) => rerender(page(now)),
  };
};
type Screens = ReturnType<typeof startScreens>;

/** Plays on, skipping every other question, until this kind is asked. False once the game ends. */
const playUntil = (screens: Screens, wanted: (decision: DecisionType) => boolean): boolean => {
  for (let i = 0; i < 1500 && !screens.game().gameOver; i++) {
    const { pendingDecision } = screens.game();
    if (pendingDecision && wanted(pendingDecision)) return true;
    if (pendingDecision) screens.dispatch({ type: "skip_decision" });
    else screens.pitch();
  }
  return false;
};
const anyQuestion = () => true;

const setHidden = (hidden: boolean) =>
  Object.defineProperty(document, "hidden", { value: hidden, configurable: true });

describe("Manager Mode's screens on the new engine", () => {
  let tapNotification: (data: unknown) => void;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(playDecisionChime).mockClear();
    Object.defineProperty(navigator, "serviceWorker", {
      configurable: true,
      value: {
        ready: new Promise(() => undefined),
        addEventListener: (_: string, listen: (event: MessageEvent) => void) => {
          tapNotification = (data) =>
            act(() => listen({ origin: "", data } as unknown as MessageEvent));
        },
        removeEventListener: vi.fn(),
      },
    });
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
    setHidden(false);
    Reflect.deleteProperty(navigator, "serviceWorker");
  });

  it("15 and 16, same: the game waits ten seconds for an answer, then skips and goes on", () => {
    const complaints = [vi.spyOn(console, "error"), vi.spyOn(console, "warn")];
    const screens = startScreens(1);
    expect(playUntil(screens, anyQuestion)).toBe(true);
    const { pitchKey } = screens.game();
    for (let i = 0; i < 5; i++) screens.pitch();
    expect(screens.game().pitchKey).toBe(pitchKey);
    expect(screen.getByText("auto-skip 10s")).toBeInTheDocument();

    act(() => vi.advanceTimersByTime(9_000));
    expect(screen.getByTestId("manager-decision-panel")).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(1_000));
    expect(screen.queryByTestId("manager-decision-panel")).not.toBeInTheDocument();
    expect(screens.game().decisionLog.at(-1)).toBe(`${pitchKey}:skip:timeout`);

    screens.pitch();
    expect(screens.game().pitchKey).toBeGreaterThan(pitchKey);
    for (const complaint of complaints) expect(complaint).not.toHaveBeenCalled();
  });

  it("17, same: each question chimes once", () => {
    const screens = startScreens(1);
    playUntil(screens, anyQuestion);
    act(() => vi.advanceTimersByTime(5_000));
    expect(playDecisionChime).toHaveBeenCalledTimes(1);
  });

  it("18, same: a notification is sent while the app is hidden, and closed by the answer", () => {
    const sent = vi.spyOn(notifications, "showManagerNotification").mockReturnValue(undefined);
    const close = vi.spyOn(notifications, "closeManagerNotification").mockReturnValue(undefined);
    const screens = startScreens(1);
    setHidden(true);
    playUntil(screens, anyQuestion);
    const { pendingDecision, pitchKey, gameInstanceId } = screens.game();
    expect(sent).toHaveBeenCalledExactlyOnceWith(pendingDecision, { pitchKey, gameInstanceId });
    close.mockClear();
    screens.dispatch({ type: "skip_decision" });
    expect(close).toHaveBeenCalled();
  });

  const onBase = (id: string) => ({ id, pitcher: "H-arm1", earned: true });
  const late = { inning: 8, score: [2, 3] as [number, number] };
  const KINDS: [DecisionType["kind"], 0 | 1, (now: Situation) => void][] = [
    ["steal", 0, (now) => (now.bases[0] = onBase("A9"))],
    ["bunt", 0, (now) => Object.assign(now, late, { bases: [null, onBase("A9"), null] })],
    ["count30", 0, (now) => (now.balls = 3)],
    ["count02", 0, (now) => (now.strikes = 2)],
    ["ibb", 1, (now) => Object.assign(now, late, { outs: 2, bases: [null, onBase("A9"), null] })],
    [
      "pinch_hitter",
      0,
      (now) => Object.assign(now, late, { outs: 1, bases: [null, onBase("A9"), null] }),
    ],
    ["defensive_shift", 1, () => {}],
  ];
  /** What each button leaves in the decision log. */
  const LOGGED: Record<string, RegExp> = {
    ...Object.fromEntries(
      ["skip", "bunt", "take", "swing", "protect", "normal", "ibb"].map((name) => [
        name,
        new RegExp(`:${name}$`),
      ]),
    ),
    ...Object.fromEntries(
      ["contact", "patient", "power", "aggressive", "balanced"].map((style) => [
        `ph_${style}`,
        new RegExp(`:pinch:${style}$`),
      ]),
    ),
    steal: /:steal:0:\d+$/,
    shift_on: /:shift:on$/,
    shift_off: /:shift:off$/,
  };
  it.each(KINDS)(
    "19 and 20, same: every notification button answers: %s",
    (kind, managedTeam, situation) => {
      const decisionValues: ManagerDecisionValues = {
        ...EVERY_PROMPT,
        stealEnabled: kind === "steal",
        pinchHitterEnabled: kind === "pinch_hitter",
        defensiveShiftEnabled: kind === "defensive_shift",
      };
      const buttons = notifications.getNotificationActions({ kind } as DecisionType);
      expect(buttons.length).toBeGreaterThan(1);
      for (const { action } of buttons) {
        const screens = startScreens(1, { managedTeam, decisionValues }, situation);
        screens.pitch();
        const { pendingDecision, pitchKey, gameInstanceId, decisionLog } = screens.game();
        expect(pendingDecision?.kind).toBe(kind);
        const tap = {
          type: "NOTIFICATION_ACTION",
          action,
          payload: pendingDecision,
          pitchKey,
          gameInstanceId,
        };
        tapNotification({ ...tap, pitchKey: pitchKey + 1 });
        tapNotification({ ...tap, gameInstanceId: "another-game" });
        expect(screens.game().pendingDecision).toEqual(pendingDecision);

        tapNotification(tap);
        const after = screens.game();
        expect(after.pendingDecision, action).toBeNull();
        expect(after.decisionLog[decisionLog.length], action).toMatch(LOGGED[action]);
        tapNotification(tap);
        expect(screens.game()).toBe(after);
        cleanup();
      }
    },
  );

  it("a pinch runner keeps the steal on the panel, at a chance of their own", () => {
    const decisionValues = { ...EVERY_PROMPT, defensiveShiftEnabled: false };
    const screens = startScreens(1, { decisionValues }, (now) => (now.bases[0] = onBase("A9")));
    screens.pitch();
    const { pendingDecision } = screens.game();
    screens.dispatch({
      type: "make_substitution",
      payload: {
        teamIdx: 0,
        kind: "batter",
        lineupIdx: 8,
        benchPlayerId: "A-bench1",
        runnerId: "A9",
      },
    });
    const now = screens.game().pendingDecision;
    if (pendingDecision?.kind !== "steal" || now?.kind !== "steal") throw new Error("not asked");
    expect(screens.game().baseRunnerIds?.[0]).toBe("A-bench1");
    expect(screen.getByTestId("manager-decision-panel")).toHaveTextContent(`${now.successPct}%`);
    fireEvent.click(screen.getByRole("button", { name: /yes, steal/i }));
    expect(screens.game().pendingDecision).toBeNull();
    expect(screens.game().decisionLog.at(-1)).toMatch(/:steal:0:\d+$/);
  });

  it("22, same: switching Manager Mode off takes the question away and the computer plays on", () => {
    const screens = startScreens(1);
    playUntil(screens, anyQuestion);
    screens.change({ managerMode: false });
    expect(screens.game().pendingDecision).toBeNull();
    const { pitchKey } = screens.game();
    screens.pitch();
    expect(screens.game().pitchKey).toBeGreaterThan(pitchKey);
  });

  it("a question to the other team goes away once the player manages their own", () => {
    const screens = startScreens(1, { managedTeam: 0 });
    // Only the team at bat is asked this.
    expect(playUntil(screens, ({ kind }) => kind === "steal" || kind === "bunt")).toBe(true);
    screens.change({ managedTeam: 1 });
    expect(["steal", "bunt"]).not.toContain(screens.game().pendingDecision?.kind);
  });

  it("320#9: an occupied base is colored and an empty one is not", () => {
    const screens = startScreens(3, { managerMode: false });
    const colors = () => {
      const [mound] =
        screen.getByTestId("field-view").firstElementChild!.firstElementChild!.children;
      const bases = [...mound.parentElement!.children].slice(2, 5);
      return bases.map((base) => getComputedStyle(base).backgroundColor);
    };
    const empty = colors()[0];
    let seen = 0;
    for (let i = 0; i < 1500 && !screens.game().gameOver; i++) {
      screens.pitch();
      const { baseLayout, baseRunnerIds } = screens.game();
      expect(colors().map((color) => color !== empty)).toEqual(baseLayout.map(Boolean));
      expect(baseLayout.map(Boolean)).toEqual(baseRunnerIds?.map(Boolean));
      if (baseLayout.some(Boolean)) seen++;
    }
    expect(seen).toBeGreaterThan(10);
  });

  it("a hitter who left the game keeps a line in the batting stats", () => {
    const screens = startScreens(1, { managerMode: false });
    const turns = () => screens.game().batterPlateAppearances?.[0]["A1"] ?? 0;
    for (let i = 0; i < 50 && turns() < 1; i++) screens.pitch();
    expect(turns()).toBe(1);
    const before = within(screen.getByTestId("batter-row-1"))
      .getAllByRole("cell")
      .slice(2)
      .map(({ textContent }) => textContent);
    screens.dispatch({
      type: "make_substitution",
      payload: { teamIdx: 0, kind: "batter", lineupIdx: 0, benchPlayerId: "A-bench1" },
    });
    expect(screen.getByTestId("batter-row-1")).toHaveTextContent("A Bench 1");
    const cells = within(screen.getByTestId("former-batter-row-1")).getAllByRole("cell");
    expect(cells[0]).toHaveTextContent("A C");
    expect(cells.slice(2).map(({ textContent }) => textContent)).toEqual(before);
    fireEvent.click(screen.getByRole("button", { name: /career/i }));
    expect(screen.queryByTestId("former-batter-row-1")).not.toBeInTheDocument();
  });
});
