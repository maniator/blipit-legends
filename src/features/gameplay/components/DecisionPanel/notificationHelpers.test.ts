import type { DecisionType } from "@feat/gameplay/context/index";
import { beforeEach, describe, expect, it, vi } from "vitest";

import {
  closeManagerNotification,
  getNotificationActions,
  getNotificationBody,
  showManagerNotification,
} from "./notificationHelpers";

// appLog is a module-level singleton; mock it so tests don't emit console output.
vi.mock("@shared/utils/logger", () => ({
  appLog: { log: vi.fn(), warn: vi.fn(), error: vi.fn() },
  createLogger: vi.fn(() => ({ log: vi.fn(), warn: vi.fn(), error: vi.fn() })),
}));

describe("getNotificationBody", () => {
  it("returns steal message with 1st base", () => {
    const d: DecisionType = { kind: "steal", base: 0, successPct: 65 };
    expect(getNotificationBody(d)).toBe("Steal from 1st base? (65% success)");
  });

  it("returns steal message with 2nd base", () => {
    const d: DecisionType = { kind: "steal", base: 1, successPct: 40 };
    expect(getNotificationBody(d)).toBe("Steal from 2nd base? (40% success)");
  });

  it("returns bunt message", () => {
    expect(getNotificationBody({ kind: "bunt" })).toBe("Sacrifice bunt opportunity");
  });

  it("returns count30 message", () => {
    expect(getNotificationBody({ kind: "count30" })).toBe("Count is 3-0 — Take or swing?");
  });

  it("returns count02 message", () => {
    expect(getNotificationBody({ kind: "count02" })).toBe("Count is 0-2 — Protect or swing?");
  });

  it("returns ibb message", () => {
    expect(getNotificationBody({ kind: "ibb" })).toBe("Intentional walk opportunity");
  });
});

describe("getNotificationActions", () => {
  it("returns steal actions", () => {
    const actions = getNotificationActions({ kind: "steal", base: 0, successPct: 50 });
    expect(actions).toEqual([
      { action: "steal", title: "⚾ Yes, steal!" },
      { action: "skip", title: "⏭ Skip" },
    ]);
  });

  it("returns bunt actions", () => {
    const actions = getNotificationActions({ kind: "bunt" });
    expect(actions).toEqual([
      { action: "bunt", title: "✅ Bunt!" },
      { action: "skip", title: "⏭ Skip" },
    ]);
  });

  it("returns count30 actions", () => {
    const actions = getNotificationActions({ kind: "count30" });
    expect(actions).toEqual([
      { action: "take", title: "🤚 Take" },
      { action: "swing", title: "⚾ Swing" },
    ]);
  });

  it("returns count02 actions", () => {
    const actions = getNotificationActions({ kind: "count02" });
    expect(actions).toEqual([
      { action: "protect", title: "🛡 Protect" },
      { action: "normal", title: "⚾ Normal" },
    ]);
  });

  it("returns ibb actions", () => {
    const actions = getNotificationActions({ kind: "ibb" });
    expect(actions).toEqual([
      { action: "ibb", title: "✅ Walk Them" },
      { action: "skip", title: "⏭ Skip" },
    ]);
  });
});

describe("showManagerNotification", () => {
  beforeEach(() => {
    (Notification as unknown as { permission: NotificationPermission }).permission = "granted";
  });

  it("skips when Notification permission is not granted", () => {
    (Notification as unknown as { permission: NotificationPermission }).permission = "denied";
    const swReadySpy = vi.fn();
    Object.defineProperty(navigator, "serviceWorker", {
      value: { ready: { then: swReadySpy } },
      configurable: true,
    });
    showManagerNotification({ kind: "bunt" }, { pitchKey: 0 });
    expect(swReadySpy).not.toHaveBeenCalled();
  });

  it("calls serviceWorker.ready when SW is available and permission is granted", async () => {
    (Notification as unknown as { permission: NotificationPermission }).permission = "granted";
    const showNotification = vi.fn().mockResolvedValue(undefined);
    const mockReg = { showNotification };
    Object.defineProperty(navigator, "serviceWorker", {
      value: { ready: Promise.resolve(mockReg) },
      configurable: true,
    });
    showManagerNotification({ kind: "bunt" }, { pitchKey: 0 });
    await new Promise((r) => setTimeout(r, 10));
    expect(showNotification).toHaveBeenCalledWith(
      "⚾ Your turn, Manager!",
      expect.objectContaining({
        body: "Sacrifice bunt opportunity",
        data: { decision: { kind: "bunt" }, pitchKey: 0 },
        tag: "manager-decision",
      }),
    );
  });
  it("falls back to plain Notification when SW showNotification rejects", async () => {
    (Notification as unknown as { permission: NotificationPermission }).permission = "granted";
    const showNotification = vi.fn().mockRejectedValue(new Error("SW failed"));
    const mockReg = { showNotification };
    Object.defineProperty(navigator, "serviceWorker", {
      value: { ready: Promise.resolve(mockReg) },
      configurable: true,
    });
    showManagerNotification({ kind: "bunt" }, { pitchKey: 0 });
    await new Promise((r) => setTimeout(r, 20));
    // Notification constructor (plain fallback) should have been called
    expect(Notification).toHaveBeenCalled();
  });

  it("opens the pending controls from a plain notification when no worker is available", () => {
    Object.defineProperty(navigator, "serviceWorker", {
      value: undefined,
      configurable: true,
    });
    const focus = vi.spyOn(window, "focus").mockImplementation(() => {});
    const open = vi.fn();
    try {
      const dispose = showManagerNotification({ kind: "ibb" }, { pitchKey: 0 }, open);
      const note = vi.mocked(Notification).mock.results.at(-1)?.value as Notification;
      note.onclick?.(new Event("click"));
      expect(open).toHaveBeenCalledOnce();
      expect(focus).toHaveBeenCalledOnce();
      dispose?.();
      note.onclick?.(new Event("click"));
      expect(open).toHaveBeenCalledOnce();
      expect(note.close).toHaveBeenCalled();
    } finally {
      focus.mockRestore();
    }
  });

  it("does not publish a resolved decision after the worker becomes ready", async () => {
    const showNotification = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "serviceWorker", {
      value: { ready: Promise.resolve({ showNotification }) },
      configurable: true,
    });
    const dispose = showManagerNotification({ kind: "bunt" }, { pitchKey: 8 });
    dispose?.();
    await Promise.resolve();
    expect(showNotification).not.toHaveBeenCalled();
  });

  it("keeps the notification body usable when the device limits action buttons", async () => {
    const showNotification = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "serviceWorker", {
      value: { ready: Promise.resolve({ showNotification }) },
      configurable: true,
    });
    Object.defineProperty(Notification, "maxActions", { value: 1, configurable: true });
    try {
      showManagerNotification({ kind: "count30" }, { pitchKey: 0 });
      await Promise.resolve();
      expect(showNotification).toHaveBeenCalledWith(
        expect.any(String),
        expect.objectContaining({
          body: expect.stringMatching(/open the game/i),
          actions: [{ action: "take", title: "🤚 Take" }],
        }),
      );
    } finally {
      Reflect.deleteProperty(Notification, "maxActions");
    }
  });
});

describe("closeManagerNotification", () => {
  it("leaves a newer pitch or another game's notification open", async () => {
    const closing = { data: { gameInstanceId: "this", pitchKey: 7 }, close: vi.fn() };
    const newer = { data: { gameInstanceId: "this", pitchKey: 8 }, close: vi.fn() };
    const other = { data: { gameInstanceId: "other", pitchKey: 7 }, close: vi.fn() };
    const getNotifications = () => [closing, newer, other];
    Object.defineProperty(navigator, "serviceWorker", {
      value: { ready: Promise.resolve({ getNotifications }) },
      configurable: true,
    });
    closeManagerNotification({ gameInstanceId: "this", pitchKey: 7 });
    await Promise.resolve();
    await Promise.resolve();
    expect(closing.close).toHaveBeenCalledOnce();
    expect(newer.close).not.toHaveBeenCalled();
    expect(other.close).not.toHaveBeenCalled();
  });

  it("calls getNotifications and closes each notification", async () => {
    const mockClose = vi.fn();
    const mockNotif = { close: mockClose };
    const getNotifications = vi.fn().mockResolvedValue([mockNotif]);
    const mockReg = { getNotifications };
    Object.defineProperty(navigator, "serviceWorker", {
      value: { ready: Promise.resolve(mockReg) },
      configurable: true,
    });
    closeManagerNotification();
    await new Promise((r) => setTimeout(r, 10));
    expect(getNotifications).toHaveBeenCalledWith({ tag: "manager-decision" });
    expect(mockClose).toHaveBeenCalled();
  });
});

describe("getNotificationBody – new decision types", () => {
  it("returns pinch_hitter message", () => {
    expect(
      getNotificationBody({ kind: "pinch_hitter", candidates: [], teamIdx: 0, lineupIdx: 0 }),
    ).toBe("Pinch hitter opportunity");
  });

  it("returns defensive_shift message", () => {
    expect(getNotificationBody({ kind: "defensive_shift" })).toBe(
      "Deploy defensive shift? (pop-outs ↑)",
    );
  });
});

describe("getNotificationActions – new decision types", () => {
  it("offers the actual bench players when pinch hitters are available", () => {
    const actions = getNotificationActions({
      kind: "pinch_hitter",
      candidates: [
        { id: "b1", name: "Lee", contactMod: 10, powerMod: 0 },
        { id: "b2", name: "Patel", contactMod: 0, powerMod: 10 },
      ],
      teamIdx: 1,
      lineupIdx: 3,
    });
    expect(actions).toEqual([
      { action: "sub_0", title: "Send up Lee" },
      { action: "sub_1", title: "Send up Patel" },
      { action: "skip", title: "⏭ Skip" },
    ]);
  });

  it("returns pinch_hitter actions with all 5 strategies and skip", () => {
    const actions = getNotificationActions({
      kind: "pinch_hitter",
      candidates: [],
      teamIdx: 0,
      lineupIdx: 0,
    });
    expect(actions).toEqual([
      { action: "ph_contact", title: "🎯 Contact" },
      { action: "ph_patient", title: "👀 Patient" },
      { action: "ph_power", title: "💪 Power" },
      { action: "ph_aggressive", title: "🔥 Aggressive" },
      { action: "ph_balanced", title: "⚖️ Balanced" },
      { action: "skip", title: "⏭ Skip" },
    ]);
  });

  it("returns defensive_shift actions with shift_on, shift_off, and skip", () => {
    const actions = getNotificationActions({ kind: "defensive_shift" });
    expect(actions).toEqual([
      { action: "shift_on", title: "📐 Shift On" },
      { action: "shift_off", title: "🏟 Normal" },
      { action: "skip", title: "⏭ Skip" },
    ]);
  });
});
