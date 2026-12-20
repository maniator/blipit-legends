import * as React from "react";
import { createPortal } from "react-dom";

import { FloatingGameRoute } from "@feat/gameplay/broadcast/pip/route";
import { type PinchHitterCandidate, Strategy, useGameContext } from "@feat/gameplay/context/index";
import { ManagerSession } from "@feat/gameplay/hooks/useManagerSession";
import { playDecisionChime } from "@feat/gameplay/utils/announce";
import { appLog } from "@shared/utils/logger";

import { DECISION_TIMEOUT_SEC } from "./constants";
import DecisionButtons from "./DecisionButtons";
import { closeManagerNotification, showManagerNotification } from "./notificationHelpers";
import { CountdownFill, CountdownLabel, CountdownRow, CountdownTrack, Panel } from "./styles";
import { useNotificationActions } from "./useNotificationActions";

type Props = {
  strategy: Strategy;
  host?: HTMLDivElement | null;
  deferred?: boolean;
  managing?: boolean;
  manageButton?: React.ReactNode;
};

const covered = (target: HTMLDivElement) =>
  document.hidden ||
  target.closest('[inert], [hidden], [aria-hidden="true"]') ||
  (document.fullscreenElement && !document.fullscreenElement.contains(target)) ||
  document.querySelector('dialog[open], [role="dialog"][aria-modal="true"]');

const fullyVisible = (target: HTMLDivElement): boolean => {
  // Info overlays this same field without moving the decision's bounds.
  // Gate only the clock so a newly arriving choice can still take focus.
  const portal = target.closest("[data-manager-host]");
  if (portal?.parentElement?.querySelector("[data-scoreboard-details]")) return false;
  const bounds = target.getBoundingClientRect();
  const host = portal?.getBoundingClientRect();
  return (
    bounds.height > 0 &&
    bounds.width > 0 &&
    target.scrollHeight <= target.clientHeight + 1 &&
    target.scrollWidth <= target.clientWidth + 1 &&
    bounds.top >= Math.max(0, host?.top ?? 0) - 1 &&
    bounds.bottom <= Math.min(window.innerHeight, host?.bottom ?? window.innerHeight) + 1 &&
    bounds.left >= Math.max(0, host?.left ?? 0) - 1 &&
    bounds.right <= Math.min(window.innerWidth, host?.right ?? window.innerWidth) + 1
  );
};

const DecisionPanel: React.FunctionComponent<Props> = ({
  strategy,
  host,
  deferred,
  managing = false,
  manageButton,
}) => {
  const { dispatch, gameInstanceId, pendingDecision: decision, pitchKey } = useGameContext();
  const pendingDecision = deferred ? null : decision;
  const [secondsLeft, setSecondsLeft] = React.useState(DECISION_TIMEOUT_SEC);
  // The portal subtree remounts when the field changes. Own the choice above it.
  const [candidate, selectCandidate] = React.useState<PinchHitterCandidate>();
  const selection = React.useContext(ManagerSession)?.selection ?? { candidate, selectCandidate };
  const panel = React.useRef<HTMLDivElement>(null);
  const { away, returnToGame } = React.useContext(FloatingGameRoute);
  const wasAway = React.useRef(away);
  const wasManaging = React.useRef(managing);
  const lastHost = React.useRef(host);
  const focusPanel = () => {
    if (!panel.current || covered(panel.current)) return;
    panel.current.focus({ preventScroll: true });
    panel.current.scrollIntoView?.({ block: "nearest" });
  };
  const openDecision = away ? returnToGame : focusPanel;
  useNotificationActions(pendingDecision, strategy, openDecision);
  const openFromPlainNotification = React.useEffectEvent(openDecision);
  React.useLayoutEffect(() => {
    const returning = (wasAway.current && !away) || (wasManaging.current && !managing);
    const moved = lastHost.current !== host;
    lastHost.current = host;
    wasAway.current = away;
    wasManaging.current = managing;
    if ((returning || moved) && !away && pendingDecision) focusPanel();
  }, [away, host, managing, pendingDecision]);

  // Countdown timer + chime + notification on new decision
  React.useEffect(() => {
    if (!pendingDecision) {
      setSecondsLeft(DECISION_TIMEOUT_SEC);
      return;
    }
    appLog.log("pendingDecision set:", pendingDecision.kind);
    setSecondsLeft(DECISION_TIMEOUT_SEC);

    // Sound alert (respects mute)
    playDecisionChime();

    const metadata = { gameInstanceId, pitchKey };
    let dismiss: (() => void) | undefined;
    // A replacement notification should supersede the old one even while its
    // worker is still registering. Tapping the body never answers the prompt.
    const handleVisibility = () => {
      if (document.hidden) {
        dismiss?.();
        dismiss = showManagerNotification(pendingDecision, metadata, () =>
          openFromPlainNotification(),
        );
      } else if (!wasAway.current && !panel.current?.contains(document.activeElement)) {
        focusPanel();
      }
    };
    if (document.hidden) handleVisibility();
    document.addEventListener("visibilitychange", handleVisibility);

    // A native PiP window may still be playing from an inert source route.
    // Its scorebug cannot substitute for an actionable decision panel.
    let revealed = false;
    const reveal = () => {
      if (!panel.current || wasAway.current || covered(panel.current)) return;
      revealed = true;
      focusPanel();
    };
    reveal();
    document.addEventListener("fullscreenchange", reveal);
    let remaining = DECISION_TIMEOUT_SEC;
    const id = setInterval(() => {
      if (!panel.current || wasAway.current || covered(panel.current)) return;
      if (!revealed) reveal();
      if (!fullyVisible(panel.current)) return;
      remaining -= 1;
      setSecondsLeft(remaining);
      if (remaining === 0) {
        clearInterval(id);
        dispatch({ type: "skip_decision" });
      }
    }, 1000);
    return () => {
      clearInterval(id);
      dismiss?.();
      closeManagerNotification(metadata);
      document.removeEventListener("fullscreenchange", reveal);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [pendingDecision, dispatch, gameInstanceId, pitchKey]);

  // Preserve the choice and time left while the manager works on a substitution
  // or opens the dugout. The interval only advances with an actionable panel.
  if (!pendingDecision || managing) return null;

  const skip = () => dispatch({ type: "skip_decision" });
  const pct = (secondsLeft / DECISION_TIMEOUT_SEC) * 100;

  const controls = (
    <Panel
      ref={panel}
      tabIndex={-1}
      role="region"
      aria-label="Manager decision"
      data-testid="manager-decision-panel"
    >
      <DecisionButtons
        pendingDecision={pendingDecision}
        hitterSelection={selection}
        strategy={strategy}
        onSkip={skip}
        onDispatch={dispatch}
      />
      <CountdownRow>
        <CountdownTrack
          role="progressbar"
          aria-label="Decision countdown until auto-skip"
          aria-valuemin={0}
          aria-valuemax={DECISION_TIMEOUT_SEC}
          aria-valuenow={secondsLeft}
          aria-valuetext={`${secondsLeft} seconds remaining`}
        >
          <CountdownFill $pct={pct} />
        </CountdownTrack>
        <CountdownLabel>auto-skip {secondsLeft}s</CountdownLabel>
        {manageButton}
      </CountdownRow>
    </Panel>
  );
  return host ? createPortal(controls, host) : controls;
};

export default DecisionPanel;
