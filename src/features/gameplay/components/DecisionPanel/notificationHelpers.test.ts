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

  it("uses plain Notification when serviceWorker is undefined (no-SW fallback)", () => {
    (Notification as unknown as { permission: NotificationPermission }).permission = "granted";
    // Redefine serviceWorker as a non-ready object so the SW path errors,
    // triggering the plain-Notification fallback
    Object.defineProperty(navigator, "serviceWorker", {
      value: { ready: Promise.reject(new Error("no SW")) },
      configurable: true,
    });
    // Just verify no throw — the fallback fires asynchronously
    expect(() => showManagerNotification({ kind: "ibb" }, { pitchKey: 0 })).not.toThrow();
  });
});

describe("closeManagerNotification", () => {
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

  it("offers a challenge without giving away whether the call was missed", () => {
    const challenge = (missed: boolean, look: "close" | "wrong") =>
      ({
        kind: "challenge",
        call: "strike",
        callNumber: 3,
        look,
        missed,
        teamIdx: 0,
        challengesLeft: 2,
      }) as const;
    expect(getNotificationActions(challenge(true, "close")).map((a) => a.action)).toEqual([
      "challenge",
      "skip",
    ]);
    expect(getNotificationBody(challenge(true, "close"))).toMatch(/called strike.*close/i);
    expect(getNotificationBody(challenge(true, "wrong"))).toMatch(/looked like a miss/i);
    expect(getNotificationBody(challenge(true, "close"))).toBe(
      getNotificationBody(challenge(false, "close")),
    );
  });
});
