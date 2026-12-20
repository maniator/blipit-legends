import * as React from "react";

import { FloatingGameRoute } from "@feat/gameplay/broadcast/pip/route";
import type { ContextValue, DecisionType } from "@feat/gameplay/context/index";
import { GameContext, GameProviderWrapper, useGameContext } from "@feat/gameplay/context/index";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { makeContextValue } from "@test/testHelpers";

import DecisionPanel from ".";

vi.mock("@feat/gameplay/utils/announce", () => ({
  playDecisionChime: vi.fn(),
  setAnnouncementVolume: vi.fn(),
  setAlertVolume: vi.fn(),
  getAnnouncementVolume: vi.fn().mockReturnValue(1),
  getAlertVolume: vi.fn().mockReturnValue(1),
  announce: vi.fn(),
  cancelAnnouncements: vi.fn(),
  isSpeechPending: vi.fn().mockReturnValue(false),
  canAnnounce: vi.fn().mockReturnValue(true),
  setSpeechRate: vi.fn(),
  playVictoryFanfare: vi.fn(),
  play7thInningStretch: vi.fn(),
}));

const renderWithContext = (ui: React.ReactElement, ctx: ContextValue = makeContextValue()) =>
  render(<GameContext.Provider value={ctx}>{ui}</GameContext.Provider>);

const setDocumentHidden = (hidden: boolean) => {
  Object.defineProperty(document, "hidden", { value: hidden, configurable: true });
};

describe("DecisionPanel", () => {
  it("keeps the chosen pinch hitter and returns focus when switching views", () => {
    const host = document.createElement("div");
    document.body.append(host);
    const dispatch = vi.fn();
    const ctx = makeContextValue({
      dispatch,
      pendingDecision: {
        kind: "pinch_hitter",
        teamIdx: 0,
        lineupIdx: 5,
        candidates: [
          { id: "b1", name: "Lee", contactMod: 10, powerMod: 0 },
          { id: "b2", name: "Patel", contactMod: 0, powerMod: 10 },
        ],
      },
    });
    const scene = (target?: HTMLDivElement) => (
      <GameContext.Provider value={ctx}>
        <DecisionPanel host={target} strategy="balanced" />
      </GameContext.Provider>
    );
    try {
      const { rerender } = render(scene());
      fireEvent.change(screen.getByTestId("pinch-hitter-select"), { target: { value: "b2" } });
      for (const destination of [host, undefined]) {
        rerender(scene(destination));
        expect(screen.getByTestId("pinch-hitter-select")).toHaveValue("b2");
        expect(screen.getByTestId("manager-decision-panel")).toHaveFocus();
      }
      fireEvent.click(screen.getByRole("button", { name: /send up pinch hitter/i }));
      expect(dispatch).toHaveBeenCalledWith({
        type: "make_substitution",
        payload: { kind: "batter", teamIdx: 0, lineupIdx: 5, benchPlayerId: "b2" },
      });
    } finally {
      host.remove();
    }
  });

  it("holds the countdown in the dugout and resumes the same decision on close", () => {
    vi.useFakeTimers();
    try {
      const state = makeContextValue({ pendingDecision: { kind: "bunt" } });
      const scene = (managing: boolean) => (
        <GameContext.Provider value={state}>
          <DecisionPanel strategy="balanced" managing={managing} />
        </GameContext.Provider>
      );
      const { rerender } = render(scene(false));
      const visible = () =>
        vi
          .spyOn(screen.getByTestId("manager-decision-panel"), "getBoundingClientRect")
          .mockReturnValue(new DOMRect(0, 10, 320, 100));
      visible();
      act(() => vi.advanceTimersByTime(3000));
      rerender(scene(true));
      act(() => vi.advanceTimersByTime(12000));
      expect(state.dispatch).not.toHaveBeenCalled();
      rerender(scene(false));
      visible();
      expect(screen.getByTestId("manager-decision-panel")).toHaveFocus();
      expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "7");
      act(() => vi.advanceTimersByTime(7000));
      expect(state.dispatch).toHaveBeenCalledExactlyOnceWith({ type: "skip_decision" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("does not auto-skip a partly visible Classic prompt or an empty layout", () => {
    vi.useFakeTimers();
    try {
      const dispatch = vi.fn();
      renderWithContext(
        <DecisionPanel strategy="balanced" />,
        makeContextValue({ dispatch, pendingDecision: { kind: "count30" } }),
      );
      const panel = screen.getByTestId("manager-decision-panel");
      const bounds = vi.spyOn(panel, "getBoundingClientRect");
      for (const rect of [new DOMRect(0, -35, 320, 100), new DOMRect(0, 0, 0, 0)]) {
        bounds.mockReturnValue(rect);
        act(() => vi.advanceTimersByTime(12000));
        expect(dispatch).not.toHaveBeenCalled();
      }
      bounds.mockReturnValue(new DOMRect(0, 10, 320, 100));
      act(() => vi.advanceTimersByTime(10000));
      expect(dispatch).toHaveBeenCalledExactlyOnceWith({ type: "skip_decision" });
    } finally {
      vi.useRealTimers();
    }
  });

  it("holds the same fullscreen decision while away and focuses it on return", () => {
    vi.useFakeTimers();
    const host = document.createElement("div");
    document.body.append(host);
    try {
      const dispatch = vi.fn();
      const state = makeContextValue({ dispatch, pendingDecision: { kind: "bunt" } });
      const scene = (away: boolean, deferred = false) => (
        <FloatingGameRoute.Provider value={{ away, setPinned: vi.fn(), returnToGame: vi.fn() }}>
          <GameContext.Provider value={state}>
            <DecisionPanel host={host} deferred={deferred} strategy="balanced" />
          </GameContext.Provider>
        </FloatingGameRoute.Provider>
      );
      const { rerender } = render(scene(false, true));
      expect(host).toBeEmptyDOMElement();
      rerender(scene(true));
      const panel = screen.getByTestId("manager-decision-panel");
      expect(host).toContainElement(panel);
      act(() => vi.advanceTimersByTime(120000));
      expect(dispatch).not.toHaveBeenCalled();
      rerender(scene(false));
      expect(panel).toHaveFocus();
      fireEvent.click(screen.getByRole("button", { name: /yes, bunt/i }));
      expect(dispatch).toHaveBeenCalledExactlyOnceWith({
        type: "bunt_attempt",
        payload: { strategy: "balanced" },
      });
    } finally {
      host.remove();
      vi.useRealTimers();
    }
  });

  it("holds a covered broadcast decision until the scoreboard closes", () => {
    vi.useFakeTimers();
    const field = document.createElement("div");
    const host = document.createElement("div");
    host.setAttribute("data-manager-host", "");
    field.append(host);
    document.body.append(field);
    try {
      const state = makeContextValue({ pendingDecision: { kind: "bunt" } });
      renderWithContext(<DecisionPanel host={host} strategy="balanced" />, state);
      const panel = screen.getByTestId("manager-decision-panel");
      vi.spyOn(panel, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 10, 320, 100));
      vi.spyOn(host, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 320, 200));
      act(() => vi.advanceTimersByTime(3000));
      const info = document.createElement("section");
      info.setAttribute("data-scoreboard-details", "");
      field.prepend(info);
      act(() => vi.advanceTimersByTime(60000));
      expect(state.dispatch).not.toHaveBeenCalled();
      expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "7");
      info.remove();
      act(() => vi.advanceTimersByTime(1000));
      expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "6");
      fireEvent.click(screen.getByRole("button", { name: /yes, bunt/i }));
      expect(state.dispatch).toHaveBeenCalledExactlyOnceWith({
        type: "bunt_attempt",
        payload: { strategy: "balanced" },
      });
    } finally {
      field.remove();
      vi.useRealTimers();
    }
  });

  it("never auto-skips a clipped decision inside a short broadcast viewport", () => {
    vi.useFakeTimers();
    const host = document.createElement("div");
    host.setAttribute("data-manager-host", "");
    document.body.append(host);
    try {
      const dispatch = vi.fn();
      renderWithContext(
        <DecisionPanel host={host} strategy="balanced" />,
        makeContextValue({ dispatch, pendingDecision: { kind: "ibb" } }),
      );
      const panel = screen.getByTestId("manager-decision-panel");
      Object.defineProperty(panel, "scrollHeight", { value: 300 });
      Object.defineProperty(panel, "clientHeight", { value: 140 });
      vi.spyOn(panel, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 280, 140));
      vi.spyOn(host, "getBoundingClientRect").mockReturnValue(new DOMRect(0, 0, 300, 150));
      act(() => vi.advanceTimersByTime(120000));
      expect(dispatch).not.toHaveBeenCalled();
    } finally {
      host.remove();
      vi.useRealTimers();
    }
  });

  it("renders nothing when pendingDecision is null", () => {
    const { container } = renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: null }),
    );
    expect(container.firstChild).toBeNull();
  });

  it("renders steal decision", () => {
    const decision: DecisionType = { kind: "steal", base: 0, successPct: 75 };
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: decision }),
    );
    expect(screen.getByText(/steal attempt/i)).toBeInTheDocument();
    expect(screen.getByText(/75%/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /yes, steal/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /skip/i })).toBeInTheDocument();
  });

  it("renders steal from 2nd base", () => {
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: { kind: "steal", base: 1, successPct: 80 } }),
    );
    expect(screen.getByText(/2nd base/i)).toBeInTheDocument();
  });

  it("renders bunt decision", () => {
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: { kind: "bunt" } }),
    );
    expect(screen.getByText(/sacrifice bunt/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /yes, bunt/i })).toBeInTheDocument();
  });

  it("renders count30 decision", () => {
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: { kind: "count30" } }),
    );
    expect(screen.getByText(/3-0/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /take/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /swing away/i })).toBeInTheDocument();
  });

  it("renders count02 decision", () => {
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: { kind: "count02" } }),
    );
    expect(screen.getByText(/0-2/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /protect/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /normal swing/i })).toBeInTheDocument();
  });

  it("renders ibb decision", () => {
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: { kind: "ibb" } }),
    );
    expect(screen.getByText(/intentional walk/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /yes, walk them/i })).toBeInTheDocument();
  });

  it("shows countdown bar and auto-skip label", () => {
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: { kind: "bunt" } }),
    );
    expect(screen.getByText(/auto-skip/i)).toBeInTheDocument();
    expect(screen.getByRole("progressbar", { name: /decision countdown/i })).toHaveAttribute(
      "aria-valuenow",
      "10",
    );
    expect(screen.getByRole("progressbar", { name: /decision countdown/i })).toHaveAttribute(
      "aria-valuetext",
      "10 seconds remaining",
    );
  });

  it("dispatches steal_attempt when Yes clicked", () => {
    const dispatch = vi.fn();
    const decision: DecisionType = { kind: "steal", base: 0, successPct: 80 };
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: decision, dispatch }),
    );
    fireEvent.click(screen.getByRole("button", { name: /yes, steal/i }));
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: "steal_attempt" }));
  });

  it("dispatches skip_decision when Skip clicked", () => {
    const dispatch = vi.fn();
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: { kind: "bunt" }, dispatch }),
    );
    fireEvent.click(screen.getByRole("button", { name: /skip/i }));
    expect(dispatch).toHaveBeenCalledWith({ type: "skip_decision" });
  });

  it("dispatches bunt_attempt when bunt Yes clicked", () => {
    const dispatch = vi.fn();
    renderWithContext(
      <DecisionPanel strategy="contact" />,
      makeContextValue({ pendingDecision: { kind: "bunt" }, dispatch }),
    );
    fireEvent.click(screen.getByRole("button", { name: /yes, bunt/i }));
    expect(dispatch).toHaveBeenCalledWith(expect.objectContaining({ type: "bunt_attempt" }));
  });

  it("dispatches set_one_pitch_modifier: take on count30 Take click", () => {
    const dispatch = vi.fn();
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: { kind: "count30" }, dispatch }),
    );
    fireEvent.click(screen.getByRole("button", { name: /take/i }));
    expect(dispatch).toHaveBeenCalledWith({ type: "set_one_pitch_modifier", payload: "take" });
  });

  it("dispatches set_one_pitch_modifier: swing on count30 Swing click", () => {
    const dispatch = vi.fn();
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: { kind: "count30" }, dispatch }),
    );
    fireEvent.click(screen.getByRole("button", { name: /swing away/i }));
    expect(dispatch).toHaveBeenCalledWith({ type: "set_one_pitch_modifier", payload: "swing" });
  });

  it("dispatches set_one_pitch_modifier: protect on count02 Protect click", () => {
    const dispatch = vi.fn();
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: { kind: "count02" }, dispatch }),
    );
    fireEvent.click(screen.getByRole("button", { name: /protect/i }));
    expect(dispatch).toHaveBeenCalledWith({ type: "set_one_pitch_modifier", payload: "protect" });
  });

  it("dispatches set_one_pitch_modifier: normal on count02 Normal click", () => {
    const dispatch = vi.fn();
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: { kind: "count02" }, dispatch }),
    );
    fireEvent.click(screen.getByRole("button", { name: /normal swing/i }));
    expect(dispatch).toHaveBeenCalledWith({ type: "set_one_pitch_modifier", payload: "normal" });
  });

  it("dispatches intentional_walk on IBB Yes click", () => {
    const dispatch = vi.fn();
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: { kind: "ibb" }, dispatch }),
    );
    fireEvent.click(screen.getByRole("button", { name: /yes, walk them/i }));
    expect(dispatch).toHaveBeenCalledWith({ type: "intentional_walk" });
  });

  it("auto-skips after countdown reaches zero", () => {
    vi.useFakeTimers();
    const dispatch = vi.fn();
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: { kind: "bunt" }, dispatch }),
    );
    vi.spyOn(screen.getByTestId("manager-decision-panel"), "getBoundingClientRect").mockReturnValue(
      new DOMRect(0, 10, 320, 100),
    );
    act(() => {
      vi.advanceTimersByTime(10000);
    });
    expect(dispatch).toHaveBeenCalledWith({ type: "skip_decision" });
    vi.useRealTimers();
  });

  it("charges only seconds when the decision is visible outside fullscreen and dialogs", () => {
    vi.useFakeTimers();
    const dispatch = vi.fn();
    const fullscreen = document.createElement("div");
    const modal = document.createElement("dialog");
    document.body.append(modal);
    try {
      renderWithContext(
        <React.StrictMode>
          <DecisionPanel strategy="balanced" />
        </React.StrictMode>,
        makeContextValue({ pendingDecision: { kind: "bunt" }, dispatch }),
      );
      const advance = (ms: number) =>
        act(() => {
          vi.advanceTimersByTime(ms);
        });
      const panel = screen.getByRole("region", { name: "Manager decision" });
      const bounds = vi.spyOn(panel, "getBoundingClientRect");
      bounds.mockReturnValue(new DOMRect(0, 10, 300, 120));
      advance(2000);
      setDocumentHidden(true);
      advance(11000);
      setDocumentHidden(false);
      Object.defineProperty(document, "fullscreenElement", {
        configurable: true,
        value: fullscreen,
      });
      advance(11000);
      Reflect.deleteProperty(document, "fullscreenElement");
      modal.open = true;
      advance(11000);
      modal.open = false;
      expect(panel).toHaveFocus();
      bounds.mockReturnValue(new DOMRect(0, -100, 300, 120));
      advance(11000);
      bounds.mockReturnValue(new DOMRect(0, 10, 300, 120));
      expect(screen.getByRole("progressbar")).toHaveAttribute("aria-valuenow", "8");
      expect(dispatch).not.toHaveBeenCalled();
      advance(8000);
      advance(10000);
      expect(dispatch).toHaveBeenCalledExactlyOnceWith({ type: "skip_decision" });
    } finally {
      modal.remove();
      Reflect.deleteProperty(document, "fullscreenElement");
      setDocumentHidden(false);
      vi.useRealTimers();
    }
  });
});

describe("DecisionPanel — service worker notification paths", () => {
  const mockNotifs = [{ close: vi.fn() }];
  const mockReg = {
    showNotification: vi.fn().mockResolvedValue(undefined),
    getNotifications: vi.fn().mockResolvedValue(mockNotifs),
  };
  const mockSW = {
    ready: Promise.resolve(mockReg),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };

  beforeAll(() => {
    Object.defineProperty(navigator, "serviceWorker", {
      value: mockSW,
      writable: true,
      configurable: true,
    });
  });

  afterAll(() => {
    Object.defineProperty(navigator, "serviceWorker", {
      value: undefined,
      writable: true,
      configurable: true,
    });
  });

  beforeEach(() => {
    vi.clearAllMocks();
    (Notification as unknown as { permission: NotificationPermission }).permission = "granted";
    setDocumentHidden(false);
    mockSW.ready = Promise.resolve(mockReg) as unknown as typeof mockSW.ready;
  });

  const getRegisteredMessageHandler = (): ((e: MessageEvent) => void) => {
    const found = mockSW.addEventListener.mock.calls.find(([event]) => event === "message");
    if (!found)
      throw new Error("No 'message' event handler was registered on navigator.serviceWorker");
    return found[1] as (e: MessageEvent) => void;
  };

  it("registers service worker message listener on mount", () => {
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: null }),
    );
    expect(mockSW.addEventListener).toHaveBeenCalledWith("message", expect.any(Function));
  });

  it("removes service worker message listener on unmount", () => {
    const { unmount } = renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: null }),
    );
    unmount();
    expect(mockSW.removeEventListener).toHaveBeenCalledWith("message", expect.any(Function));
  });

  const notificationMessage = (
    action: string,
    decision: DecisionType,
    { gameInstanceId, pitchKey = 0 }: { gameInstanceId?: string; pitchKey?: number } = {},
  ) =>
    ({
      data: {
        type: "NOTIFICATION_ACTION",
        action,
        payload: decision,
        gameInstanceId,
        pitchKey,
      },
    }) as MessageEvent;

  it("calls showNotification via SW when pendingDecision is set while tab is hidden", async () => {
    setDocumentHidden(true);
    await act(async () => {
      renderWithContext(
        <DecisionPanel strategy="balanced" />,
        makeContextValue({ pendingDecision: { kind: "bunt" } }),
      );
    });
    expect(mockReg.showNotification).toHaveBeenCalledWith(
      expect.stringContaining("Manager"),
      expect.objectContaining({
        data: expect.objectContaining({ decision: { kind: "bunt" }, pitchKey: 0 }),
        tag: "manager-decision",
      }),
    );
  });

  it("handles steal SW notification action", () => {
    const dispatch = vi.fn();
    const decision: DecisionType = { kind: "steal", base: 0, successPct: 80 };
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: decision, dispatch }),
    );
    const handler = getRegisteredMessageHandler();
    act(() => {
      handler({
        data: notificationMessage("steal", decision).data,
      } as MessageEvent);
    });
    expect(dispatch).toHaveBeenCalledExactlyOnceWith({
      type: "steal_attempt",
      payload: { base: 0, successPct: 80 },
    });
  });

  it("uses the current strategy for a bunt from the notification", () => {
    const dispatch = vi.fn();
    renderWithContext(
      <DecisionPanel strategy="contact" />,
      makeContextValue({ pendingDecision: { kind: "bunt" }, dispatch }),
    );
    const handler = getRegisteredMessageHandler();
    act(() => {
      handler({
        data: notificationMessage("bunt", { kind: "bunt" }).data,
      } as MessageEvent);
    });
    expect(dispatch).toHaveBeenCalledExactlyOnceWith({
      type: "bunt_attempt",
      payload: { strategy: "contact" },
    });
  });

  it.each([
    ["count30", "take", { type: "set_one_pitch_modifier", payload: "take" }],
    ["count30", "swing", { type: "set_one_pitch_modifier", payload: "swing" }],
    ["count02", "protect", { type: "set_one_pitch_modifier", payload: "protect" }],
    ["count02", "normal", { type: "set_one_pitch_modifier", payload: "normal" }],
    ["ibb", "ibb", { type: "intentional_walk" }],
    ["bunt", "skip", { type: "skip_decision" }],
    ["defensive_shift", "shift_on", { type: "set_defensive_shift", payload: true }],
  ] as const)("accepts the %s notification action %s", (kind, action, expected) => {
    const dispatch = vi.fn();
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: { kind }, dispatch }),
    );
    const handler = getRegisteredMessageHandler();
    act(() => handler(notificationMessage(action, { kind })));
    expect(dispatch).toHaveBeenCalledExactlyOnceWith(expected);
  });

  it("rejects an unoffered command and stale runner or odds at the same pitch", () => {
    const dispatch = vi.fn();
    const steal: DecisionType = { kind: "steal", base: 1, successPct: 74 };
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: steal, dispatch }),
    );
    const handler = getRegisteredMessageHandler();
    act(() => {
      handler(
        new MessageEvent("message", {
          origin: "https://another.example",
          data: notificationMessage("steal", steal).data,
        }),
      );
      handler(notificationMessage("ibb", steal));
      handler(notificationMessage("steal", { ...steal, base: 0 }));
      handler(notificationMessage("steal", { ...steal, successPct: 99 }));
    });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it.each([
    ["ibb", { type: "intentional_walk" }],
    ["steal", { type: "steal_attempt", payload: { base: 1, successPct: 77 } }],
    ["skip", { type: "skip_decision" }],
  ] as const)("supports %s on the combined walk and steal notification", (action, expected) => {
    const dispatch = vi.fn();
    const pendingDecision: DecisionType = { kind: "ibb_or_steal", base: 1, successPct: 77 };
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision, dispatch }),
    );
    const handler = getRegisteredMessageHandler();
    act(() => handler(notificationMessage(action, pendingDecision)));
    expect(dispatch).toHaveBeenCalledExactlyOnceWith(expected);
  });

  it("ignores a duplicate tap before React publishes the first answer", () => {
    const onDispatch = vi.fn();
    const decision: DecisionType = { kind: "count30" };
    let gameInstanceId: string | undefined;
    const Game = () => {
      const { dispatch, gameInstanceId: currentId } = useGameContext();
      React.useEffect(() => {
        gameInstanceId = currentId;
        dispatch({ type: "set_pending_decision", payload: decision });
      }, [dispatch, currentId]);
      return <DecisionPanel strategy="balanced" />;
    };
    render(
      <GameProviderWrapper onDispatch={onDispatch} typedCommentary>
        <Game />
      </GameProviderWrapper>,
    );
    onDispatch.mockClear();
    const handler = getRegisteredMessageHandler();
    const event = notificationMessage("take", decision, { gameInstanceId });
    act(() => {
      handler(event);
      handler(event);
    });
    // Both taps came before the first pitch. Persist exactly one answer
    // against that same count, even with the dispatch observer installed.
    expect(onDispatch).toHaveBeenCalledExactlyOnceWith(
      { type: "set_one_pitch_modifier", payload: "take" },
      0,
    );
  });

  it("makes a real pinch substitution and rejects obsolete choices for this lineup slot", () => {
    const dispatch = vi.fn();
    const pinch: DecisionType = {
      kind: "pinch_hitter",
      teamIdx: 1,
      lineupIdx: 6,
      candidates: [
        { id: "b1", name: "Lee", contactMod: 10, powerMod: 0 },
        { id: "b2", name: "Patel", contactMod: 0, powerMod: 10 },
      ],
    };
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: pinch, dispatch }),
    );
    const handler = getRegisteredMessageHandler();
    act(() => {
      handler(notificationMessage("ph_power", pinch));
      handler(notificationMessage("sub_1", { ...pinch, lineupIdx: 3 }));
      handler(
        notificationMessage("sub_1", { ...pinch, candidates: [...pinch.candidates].reverse() }),
      );
    });
    expect(dispatch).not.toHaveBeenCalled();
    act(() => handler(notificationMessage("sub_1", pinch)));
    expect(dispatch.mock.calls).toEqual([
      [
        {
          type: "make_substitution",
          payload: { kind: "batter", teamIdx: 1, lineupIdx: 6, benchPlayerId: "b2" },
        },
      ],
      [{ type: "set_pinch_hitter_strategy", payload: "contact" }],
    ]);
  });

  it("returns to the retained game on a notification body click without answering", () => {
    const dispatch = vi.fn();
    const returnToGame = vi.fn();
    renderWithContext(
      <FloatingGameRoute.Provider value={{ away: true, setPinned: vi.fn(), returnToGame }}>
        <DecisionPanel strategy="balanced" />
      </FloatingGameRoute.Provider>,
      makeContextValue({ pendingDecision: { kind: "bunt" }, dispatch }),
    );
    const handler = getRegisteredMessageHandler();
    act(() => {
      handler({
        data: notificationMessage("focus", { kind: "bunt" }).data,
      } as MessageEvent);
    });
    expect(dispatch).not.toHaveBeenCalled();
    expect(returnToGame).toHaveBeenCalledOnce();
  });

  it("ignores stale notification actions from a different pitch or decision", () => {
    const dispatch = vi.fn();
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({
        gameInstanceId: "game-current",
        pendingDecision: { kind: "bunt" },
        pitchKey: 7,
        dispatch,
      }),
    );
    const handler = getRegisteredMessageHandler();
    act(() => {
      handler(
        notificationMessage(
          "bunt",
          { kind: "bunt" },
          { gameInstanceId: "game-current", pitchKey: 6 },
        ),
      );
      handler(
        notificationMessage(
          "bunt",
          { kind: "steal", base: 0, successPct: 80 },
          {
            gameInstanceId: "game-current",
            pitchKey: 7,
          },
        ),
      );
      handler(
        notificationMessage("bunt", { kind: "bunt" }, { gameInstanceId: "game-old", pitchKey: 7 }),
      );
    });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("ignores non-NOTIFICATION_ACTION messages", () => {
    const dispatch = vi.fn();
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: { kind: "bunt" }, dispatch }),
    );
    const handler = getRegisteredMessageHandler();
    act(() => {
      handler({ data: { type: "SOME_OTHER_MESSAGE", action: "skip" } } as MessageEvent);
    });
    expect(dispatch).not.toHaveBeenCalled();
  });

  it("handles pinch strategies when the bench is empty", () => {
    const dispatch = vi.fn();
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({
        pendingDecision: { kind: "pinch_hitter", candidates: [], teamIdx: 0, lineupIdx: 0 },
        dispatch,
      }),
    );
    const handler = getRegisteredMessageHandler();
    const cases = [
      { action: "ph_contact", expected: { type: "set_pinch_hitter_strategy", payload: "contact" } },
      { action: "ph_patient", expected: { type: "set_pinch_hitter_strategy", payload: "patient" } },
      { action: "ph_power", expected: { type: "set_pinch_hitter_strategy", payload: "power" } },
      {
        action: "ph_aggressive",
        expected: { type: "set_pinch_hitter_strategy", payload: "aggressive" },
      },
      {
        action: "ph_balanced",
        expected: { type: "set_pinch_hitter_strategy", payload: "balanced" },
      },
    ];
    for (const { action, expected } of cases) {
      dispatch.mockClear();
      act(() => {
        handler({
          data: notificationMessage(action, {
            kind: "pinch_hitter",
            candidates: [],
            teamIdx: 0,
            lineupIdx: 0,
          }).data,
        } as MessageEvent);
      });
      expect(dispatch).toHaveBeenCalledWith(expected);
    }
  });

  it("handles shift_off SW notification action", () => {
    const dispatch = vi.fn();
    renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: { kind: "defensive_shift" }, dispatch }),
    );
    const handler = getRegisteredMessageHandler();
    act(() => {
      handler({
        data: notificationMessage("shift_off", { kind: "defensive_shift" }).data,
      } as MessageEvent);
    });
    expect(dispatch).toHaveBeenCalledWith({ type: "set_defensive_shift", payload: false });
  });

  it("re-sends notification on visibilitychange when tab becomes hidden", async () => {
    await act(async () => {
      renderWithContext(
        <DecisionPanel strategy="balanced" />,
        makeContextValue({ pendingDecision: { kind: "bunt" } }),
      );
    });
    mockReg.showNotification.mockClear();
    // Simulate the tab becoming hidden
    Object.defineProperty(document, "hidden", { value: true, configurable: true });
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
    });
    // Give the SW promise time to settle
    await act(async () => {
      await new Promise((r) => setTimeout(r, 10));
    });
    Object.defineProperty(document, "hidden", { value: false, configurable: true });
    expect(mockReg.showNotification).toHaveBeenCalled();
  });
});

describe("DecisionPanel — closes notification", () => {
  const mockNotifs = [{ close: vi.fn() }];
  const mockReg = {
    showNotification: vi.fn().mockResolvedValue(undefined),
    getNotifications: vi.fn().mockResolvedValue(mockNotifs),
  };
  const mockSW = {
    ready: Promise.resolve(mockReg),
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  };

  beforeAll(() => {
    Object.defineProperty(navigator, "serviceWorker", {
      value: mockSW,
      writable: true,
      configurable: true,
    });
  });

  afterAll(() => {
    Object.defineProperty(navigator, "serviceWorker", {
      value: undefined,
      writable: true,
      configurable: true,
    });
  });

  it("closes notification when decision is resolved (pendingDecision → null)", async () => {
    const { rerender } = renderWithContext(
      <DecisionPanel strategy="balanced" />,
      makeContextValue({ pendingDecision: { kind: "bunt" } }),
    );
    await act(async () => {
      rerender(
        <GameContext.Provider value={makeContextValue({ pendingDecision: null })}>
          <DecisionPanel strategy="balanced" />
        </GameContext.Provider>,
      );
    });
    expect(mockReg.getNotifications).toHaveBeenCalled();
  });
});
