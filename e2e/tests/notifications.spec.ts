import { expect, test } from "@playwright/test";

import { loadFixture, resetAppState, startGameViaPlayBall } from "../utils/helpers";

interface NotificationWindow extends Window {
  notices: { title: string; options?: NotificationOptions }[];
}

/** Observe the worker request itself without displaying a system notification. */
test.describe("Notifications smoke — decision panel", { tag: "@chromium-only" }, () => {
  test("only a hidden, permitted decision sends its actions to the worker", async ({ page }) => {
    await page.addInitScript(() => {
      // In headless Chromium, grantPermissions can change navigator.permissions
      // while Notification.permission stays denied. Control the API the panel reads.
      Object.defineProperty(Notification, "permission", { configurable: true, value: "denied" });
      const notices: NotificationWindow["notices"] = [];
      (window as unknown as NotificationWindow).notices = notices;
      ServiceWorkerRegistration.prototype.showNotification = async (title, options) => {
        notices.push({ title, options });
      };
    });
    await loadFixture(page, "pending-decision.json");
    const panel = page.getByTestId("manager-decision-panel");
    await expect(panel).toBeVisible({ timeout: 10_000 });
    const read = () => page.evaluate(() => (window as unknown as NotificationWindow).notices);
    const setHidden = (hidden: boolean) =>
      page.evaluate((value) => {
        Object.defineProperty(document, "hidden", { configurable: true, value });
        document.dispatchEvent(new Event("visibilitychange"));
      }, hidden);
    await setHidden(true);
    // A visible, actionable prompt has a countdown. Hold it during worker startup.
    await expect
      .poll(() =>
        page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state),
      )
      .toBe("activated");
    await setHidden(false);
    expect(await read()).toEqual([]);
    const limit = await page.evaluate(() => {
      Object.defineProperty(Notification, "permission", { value: "granted" });
      return (Notification as typeof Notification & { maxActions?: number }).maxActions;
    });
    await setHidden(false);
    expect(await read()).toEqual([]);
    await setHidden(true);
    await expect.poll(read).toHaveLength(1);
    const [notice] = await read();
    expect(notice).toMatchObject({
      title: expect.stringContaining("Manager"),
      options: {
        tag: expect.stringMatching(/^manager-decision:.+/),
        body: expect.stringContaining("defensive shift"),
        requireInteraction: true,
        data: {
          decision: { kind: "defensive_shift" },
          clientId: expect.stringMatching(/\S/),
          gameInstanceId: expect.stringMatching(/\S/),
          pitchKey: 28,
        },
        actions: ["shift_on", "shift_off", "skip"]
          .slice(0, limit)
          .map((action) => expect.objectContaining({ action })),
      },
    });
    if (limit !== undefined && limit < 3)
      expect(notice.options?.body).toContain("Open the game for all options.");
    // A real worker sees the initial URL of each SPA tab. An unrelated
    // document opened directly on /game must not steal this decision.
    const other = await page.context().newPage();
    await other.goto("/game");
    await other.evaluate(() => {
      navigator.serviceWorker.addEventListener("message", ({ data }) => {
        if (data?.type === "NOTIFICATION_ACTION") document.body.dataset.misrouted = "yes";
      });
    });
    const [worker] = page.context().serviceWorkers();
    const reply = (data: unknown) =>
      worker.evaluate(async (payload) => {
        const waits: Promise<unknown>[] = [];
        self.dispatchEvent(
          Object.assign(new Event("notificationclick"), {
            action: "shift_on",
            notification: { data: payload, close() {} },
            waitUntil(promise: Promise<unknown>) {
              waits.push(promise);
            },
          }),
        );
        await Promise.all(waits);
      }, data);
    const data = notice.options?.data;
    await reply({ ...data, gameInstanceId: data.gameInstanceId + "-old" });
    await reply({ ...data, clientId: "closed-window" });
    await expect(panel).toBeVisible();
    await reply(data);
    await expect(panel).toBeHidden();
    expect(await other.locator("body").getAttribute("data-misrouted")).toBeNull();
  });
});

/**
 * Notification permission UI test — verifies that ManagerModeControls renders
 * a notification state indicator (badge) when manager mode is enabled.
 * The badge shows one of: "🔔 on", "🔔 click to enable", or "🔕 blocked"
 * depending on the current Notification permission level.
 */
test.describe("Notifications smoke — permission badge", { tag: "@chromium-only" }, () => {
  test.beforeEach(async ({ page, context }) => {
    await context.grantPermissions(["notifications"]);
    await resetAppState(page);
  });

  test("notification state indicator appears when manager mode is enabled", async ({ page }) => {
    await startGameViaPlayBall(page, { seed: "notif-badge1" });

    // Enable manager mode via the UI toggle.  handleManagerModeChange fires
    // which explicitly calls setNotifPermission(Notification.permission).
    await page.getByTestId("manager-mode-toggle").check();

    // A notification state badge is rendered regardless of permission level:
    // "🔔 on" (granted), "🔔 click to enable" (default), "🔕 blocked" (denied).
    await expect(page.getByTestId("notif-permission-badge")).toBeVisible({ timeout: 5_000 });
  });
});
