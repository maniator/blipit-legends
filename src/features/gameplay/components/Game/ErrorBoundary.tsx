import * as React from "react";

import { theme } from "@shared/theme";
import { reportError } from "@shared/utils/reportErrors";
import {
  buildIssueUrl,
  buildReportEmailUrl,
  CONTACT_EMAIL,
  describeReport,
} from "@shared/utils/reportLinks";

const GAME_LS_KEYS = [
  "speed",
  "announcementVolume",
  "alertVolume",
  "managerMode",
  "strategy",
  "managedTeam",
];

const clearGameStorage = () => {
  try {
    GAME_LS_KEYS.forEach((k) => localStorage.removeItem(k));
  } catch {
    // ignore
  }
  try {
    indexedDB.deleteDatabase("ballgame");
  } catch {
    // ignore
  }
};

/** Returns true when the error is a dynamic-import / chunk-load failure. */
export function isChunkLoadError(err: unknown): boolean {
  if (err == null) return false;
  const msg = err instanceof Error ? err.message : String(err);
  const name = err instanceof Error ? (err.name ?? "") : "";
  return (
    name === "ChunkLoadError" ||
    /ChunkLoadError/.test(msg) ||
    /Loading chunk \d+ failed/.test(msg) ||
    /Failed to fetch dynamically imported module/.test(msg) ||
    /error loading dynamically imported module/i.test(msg) ||
    /Unable to preload CSS/.test(msg)
  );
}

interface State {
  hasError: boolean;
  message: string;
  isChunkLoad: boolean;
}

const BTN_STYLE: React.CSSProperties = {
  border: "none",
  padding: "12px 24px",
  borderRadius: 8,
  cursor: "pointer",
  fontSize: 15,
  fontFamily: "inherit",
  fontWeight: "bold",
};

const LINK_STYLE: React.CSSProperties = {
  color: theme.colors.textLink,
};

export class ErrorBoundary extends React.Component<React.PropsWithChildren, State> {
  state: State = { hasError: false, message: "", isChunkLoad: false };

  static getDerivedStateFromError(err: unknown): State {
    return {
      hasError: true,
      // Some code sets a message that is not text.
      message: String(err instanceof Error ? err.message : err),
      isChunkLoad: isChunkLoadError(err),
    };
  }

  componentDidCatch(err: unknown): void {
    reportError(err, true);
  }

  handleReset = () => {
    clearGameStorage();
    window.location.reload();
  };

  handleReload = () => {
    window.location.reload();
  };

  handleHardReload = async () => {
    try {
      if ("serviceWorker" in navigator) {
        const registrations = await navigator.serviceWorker.getRegistrations();
        await Promise.all(registrations.map((r) => r.unregister()));
      }
    } catch {
      // ignore SW errors
    }
    try {
      if ("caches" in window) {
        const keys = await caches.keys();
        await Promise.all(keys.map((k) => caches.delete(k)));
      }
    } catch {
      // ignore cache errors
    }
    window.location.reload();
  };

  render() {
    if (!this.state.hasError) return this.props.children;

    const { message, isChunkLoad } = this.state;
    // Direct links: the contact page is a separate download, which may be what failed.
    const details = describeReport({ source: "error-boundary", error: message });
    const issueUrl = buildIssueUrl("bug_report.yml", details);
    const emailUrl = buildReportEmailUrl(details);

    return (
      <div
        style={{
          color: theme.colors.textPrimary,
          padding: "40px 24px",
          fontFamily: "Lucida Console, monospace",
          background: theme.colors.bgVoid,
          minHeight: "100vh",
        }}
      >
        <h1 style={{ color: theme.colors.accentPrimary }}>Something went wrong</h1>
        <p style={{ color: theme.colors.textError, fontSize: 13 }}>{message}</p>
        {isChunkLoad ? (
          <>
            <p style={{ color: theme.colors.textBody, fontSize: 14, maxWidth: 480 }}>
              This usually happens after an update. Reloading should fix it.
            </p>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <button
                onClick={this.handleReload}
                style={{
                  ...BTN_STYLE,
                  background: theme.colors.accentPrimary,
                  color: theme.colors.btnPrimaryText,
                }}
              >
                Reload app
              </button>
              <button
                onClick={this.handleHardReload}
                style={{
                  ...BTN_STYLE,
                  background: theme.colors.bgInput,
                  color: theme.colors.textPrimary,
                }}
              >
                Hard reload (clear cache)
              </button>
            </div>
            <p
              style={{ color: theme.colors.textDimmer, fontSize: 12, maxWidth: 480, marginTop: 24 }}
            >
              Still broken after reloading?
            </p>
            <p style={{ color: theme.colors.textBody, fontSize: 13, maxWidth: 480 }}>
              Please report it{" "}
              <a href={issueUrl} target="_blank" rel="noopener noreferrer" style={LINK_STYLE}>
                on GitHub
              </a>{" "}
              or email{" "}
              <a href={emailUrl} style={LINK_STYLE}>
                {CONTACT_EMAIL}
              </a>
              .
            </p>
            <button
              onClick={this.handleReset}
              style={{
                ...BTN_STYLE,
                background: theme.colors.bgDecisionButton,
                color: theme.colors.textPrimary,
                fontSize: 13,
              }}
            >
              Clear all app data &amp; reload
            </button>
          </>
        ) : (
          <>
            <p style={{ color: theme.colors.textBody, fontSize: 14, maxWidth: 480 }}>
              Your saved data may be corrupted. Try a hard reload first — if the problem persists,
              resetting will clear local app data (including saves) and reload the page.
            </p>
            <p style={{ color: theme.colors.textBody, fontSize: 13, maxWidth: 480 }}>
              If this keeps happening, please report it{" "}
              <a href={issueUrl} target="_blank" rel="noopener noreferrer" style={LINK_STYLE}>
                on GitHub
              </a>{" "}
              or email{" "}
              <a href={emailUrl} style={LINK_STYLE}>
                {CONTACT_EMAIL}
              </a>
              .
            </p>
            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <button
                onClick={this.handleHardReload}
                style={{
                  ...BTN_STYLE,
                  background: theme.colors.bgInput,
                  color: theme.colors.textPrimary,
                }}
              >
                Hard reload (clear cache)
              </button>
              <button
                onClick={this.handleReset}
                style={{
                  ...BTN_STYLE,
                  background: theme.colors.bgDecisionButton,
                  color: theme.colors.textPrimary,
                }}
              >
                Reset &amp; Reload
              </button>
            </div>
          </>
        )}
      </div>
    );
  }
}
