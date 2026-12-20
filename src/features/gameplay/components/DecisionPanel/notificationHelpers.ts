import type { DecisionType } from "@feat/gameplay/context/index";
import { appLog } from "@shared/utils/logger";

import { NOTIF_TAG } from "./constants";

export interface ServiceWorkerNotificationOptions extends NotificationOptions {
  actions?: { action: string; title: string }[];
  data?: unknown;
}

export interface ManagerNotificationData {
  clientId?: string;
  decision: DecisionType;
  gameInstanceId?: string;
  pitchKey: number;
}

export const getNotificationBody = (d: DecisionType): string => {
  switch (d.kind) {
    case "steal":
      return `Steal from ${d.base === 0 ? "1st" : "2nd"} base? (${d.successPct}% success)`;
    case "bunt":
      return "Sacrifice bunt opportunity";
    case "count30":
      return "Count is 3-0 — Take or swing?";
    case "count02":
      return "Count is 0-2 — Protect or swing?";
    case "ibb":
      return "Intentional walk opportunity";
    case "ibb_or_steal":
      return `Intentional walk or steal from ${d.base === 0 ? "1st" : "2nd"}? (${d.successPct}% steal success)`;
    case "pinch_hitter": {
      const vs = d.pitcherHandedness ? ` vs ${d.pitcherHandedness}HP` : "";
      const edge =
        d.currentBatterMatchupDeltaPct !== undefined
          ? ` (current edge ${d.currentBatterMatchupDeltaPct >= 0 ? "+" : ""}${d.currentBatterMatchupDeltaPct}%)`
          : "";
      return `Pinch hitter opportunity${vs}${edge}`;
    }
    case "defensive_shift":
      return "Deploy defensive shift? (pop-outs ↑)";
    default:
      return "Manager decision needed";
  }
};

export const getNotificationActions = (d: DecisionType): { action: string; title: string }[] => {
  switch (d.kind) {
    case "steal":
      return [
        { action: "steal", title: "⚾ Yes, steal!" },
        { action: "skip", title: "⏭ Skip" },
      ];
    case "bunt":
      return [
        { action: "bunt", title: "✅ Bunt!" },
        { action: "skip", title: "⏭ Skip" },
      ];
    case "count30":
      return [
        { action: "take", title: "🤚 Take" },
        { action: "swing", title: "⚾ Swing" },
      ];
    case "count02":
      return [
        { action: "protect", title: "🛡 Protect" },
        { action: "normal", title: "⚾ Normal" },
      ];
    case "ibb":
      return [
        { action: "ibb", title: "✅ Walk Them" },
        { action: "skip", title: "⏭ Skip" },
      ];
    case "ibb_or_steal":
      return [
        { action: "ibb", title: "🥾 Walk Them" },
        { action: "steal", title: `⚡ Steal! (${d.successPct}%)` },
        { action: "skip", title: "⏭ Skip" },
      ];
    case "pinch_hitter":
      if (d.candidates.length > 0)
        return [
          ...d.candidates.map((player, index) => ({
            action: `sub_${index}`,
            title: `Send up ${player.name}`,
          })),
          { action: "skip", title: "⏭ Skip" },
        ];
      return [
        { action: "ph_contact", title: "🎯 Contact" },
        { action: "ph_patient", title: "👀 Patient" },
        { action: "ph_power", title: "💪 Power" },
        { action: "ph_aggressive", title: "🔥 Aggressive" },
        { action: "ph_balanced", title: "⚖️ Balanced" },
        { action: "skip", title: "⏭ Skip" },
      ];
    case "defensive_shift":
      return [
        { action: "shift_on", title: "📐 Shift On" },
        { action: "shift_off", title: "🏟 Normal" },
        { action: "skip", title: "⏭ Skip" },
      ];
    default:
      return [{ action: "skip", title: "⏭ Skip" }];
  }
};

type NotificationKey = Pick<ManagerNotificationData, "gameInstanceId" | "pitchKey">;

// The client ID lives exactly as long as this document. A worker can restart
// after the notification is shown, so keep the address in the notification.
let clientId: string | undefined;
const notificationTag = () => (clientId ? `${NOTIF_TAG}:${clientId}` : NOTIF_TAG);

function identifyWindow(worker: ServiceWorker) {
  return new Promise<void>((resolve) => {
    const { port1, port2 } = new MessageChannel();
    const finish = () => {
      clearTimeout(timeout);
      port1.close();
      resolve();
    };
    // An older active worker can still be awaiting a user-requested reload.
    const timeout = setTimeout(finish, 800);
    port1.onmessage = ({ data }) => {
      if (typeof data === "string" && data) clientId = data;
      finish();
    };
    worker.postMessage({ type: "MANAGER_CLIENT_ID" }, [port2]);
  });
}

/** Returns a cleanup for late worker registration and the plain notification fallback. */
export const showManagerNotification = (
  decision: DecisionType,
  metadata: NotificationKey,
  onFocus?: () => void,
): (() => void) | undefined => {
  if (typeof Notification === "undefined" || Notification.permission !== "granted") return;

  const title = "⚾ Your turn, Manager!";
  const body = getNotificationBody(decision);
  const openGame = `${body} Open the game for all options.`;
  let disposed = false;
  let fallback: Notification | undefined;
  const showPlain = () => {
    if (disposed) return;
    try {
      const note = new Notification(title, { body: openGame, tag: NOTIF_TAG });
      fallback = note;
      note.onclick = () => {
        if (disposed) return;
        note.close();
        window.focus();
        onFocus?.();
      };
    } catch (error) {
      appLog.error("Plain manager notification failed", error);
    }
  };

  if (navigator.serviceWorker) {
    navigator.serviceWorker.ready
      .then(async (reg) => {
        if (!disposed && !clientId && reg.active) await identifyWindow(reg.active);
        if (disposed) return;
        const options = getNotificationActions(decision);
        const limit = (Notification as typeof Notification & { maxActions?: number }).maxActions;
        const actions = options.slice(0, limit);
        return reg.showNotification(title, {
          body: actions.length < options.length ? openGame : body,
          tag: notificationTag(),
          actions,
          data: { clientId, decision, ...metadata } satisfies ManagerNotificationData,
          requireInteraction: true,
        } as ServiceWorkerNotificationOptions);
      })
      .catch((error) => {
        appLog.warn("Manager notification buttons unavailable", error);
        showPlain();
      });
  } else {
    showPlain();
  }

  return () => {
    disposed = true;
    fallback?.close();
  };
};

/** Cleanup may run after a new pitch or another game has replaced the notification. */
export const closeManagerNotification = (resolved?: NotificationKey): void => {
  navigator.serviceWorker?.ready
    .then((reg) => reg.getNotifications({ tag: notificationTag() }))
    .then((list) => {
      for (const note of list) {
        const data: ManagerNotificationData | undefined = note.data;
        if (
          !resolved ||
          (data?.gameInstanceId === resolved.gameInstanceId && data?.pitchKey === resolved.pitchKey)
        )
          note.close();
      }
    })
    .catch(() => {});
};
