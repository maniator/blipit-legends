import * as React from "react";

import type { ManagerDecisionValues } from "@feat/gameplay/context/managerDecisionValues";
import {
  DEFAULT_MANAGER_DECISION_VALUES,
  getDefaultDecisionValues,
  STEAL_PCT_MAX,
  STEAL_PCT_MIN,
} from "@feat/gameplay/context/managerDecisionValues";
import TouchTooltip from "@shared/components/TouchTooltip";

import {
  DecisionPanelClose,
  DecisionPanelFooter,
  DecisionPanelSection,
  DecisionPanelTitle,
  DecisionPanelTitleRow,
  DecisionResetButton,
  DecisionResetConfirmRow,
  DecisionRow,
  DecisionRowLabel,
  DecisionRowValue,
  DecisionToggleRow,
  DecisionTuningBackdrop,
  DecisionTuningPanel,
  DecisionTuningToggle,
} from "./styles";

interface Props {
  values: ManagerDecisionValues;
  onChange: (values: ManagerDecisionValues) => void;
  onReset: () => void;
  /**
   * Optional callback fired whenever the panel opens or closes. Used by the
   * parent to auto-pause the simulation while the mobile bottom-sheet covers
   * the field, then restore the prior pause state on close.
   */
  onOpenChange?: (open: boolean) => void;
  /**
   * When true, hides all player-facing controls (steal master switch, offer
   * threshold, bunt, IBB, pinch hitter, defensive shift) and shows only the
   * AI-affecting settings (AI steal threshold, AI pitching aggressiveness).
   * Used in spectator/watch mode where the human has no agency.
   */
  spectatorMode?: boolean;
}

/**
 * Half-width of the "Modern" label deadband around the default
 * AI-pitching-aggressiveness value (50). Anything within ±MODERN_DEADBAND of
 * the default reads as "Modern" so small slider nudges don't flip the label
 * between Old-school / Modern / Bullpen.
 */
const MODERN_DEADBAND = 4;

/** Returns true when every field of `values` matches the current defaults. */
const isAtDefaults = (values: ManagerDecisionValues): boolean => {
  const defaults = getDefaultDecisionValues();
  return (Object.keys(defaults) as Array<keyof ManagerDecisionValues>).every(
    (key) => values[key] === defaults[key],
  );
};

const ManagerDecisionValuesPanel: React.FunctionComponent<Props> = ({
  values,
  onChange,
  onReset,
  onOpenChange,
  spectatorMode = false,
}) => {
  const [open, setOpen] = React.useState(false);
  const [confirmReset, setConfirmReset] = React.useState(false);
  const toggleRef = React.useRef<HTMLButtonElement>(null);
  const closeBtnRef = React.useRef<HTMLButtonElement>(null);
  const resetBtnRef = React.useRef<HTMLButtonElement>(null);
  const focusTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // Cancel any pending focus-restore timer (if any) on unmount.
  React.useEffect(() => {
    return () => {
      if (focusTimerRef.current !== null) clearTimeout(focusTimerRef.current);
    };
  }, []);
  const titleId = React.useId();
  const pitchingTicksHintId = React.useId();

  // Notify parent so it can pause/restore the sim while the panel is open.
  React.useEffect(() => {
    onOpenChange?.(open);
  }, [open, onOpenChange]);

  // Move focus into the dialog when it opens (WCAG 2.1 APG dialog pattern).
  // Focus the ✕ close button so keyboard users can dismiss immediately or Tab
  // into the controls. Focus is restored to the toggle on close (see closePanel).
  React.useEffect(() => {
    if (open) closeBtnRef.current?.focus();
  }, [open]);

  // Clear confirm-reset state when the panel closes.
  React.useEffect(() => {
    if (!open) setConfirmReset(false);
  }, [open]);

  // Close on Escape and restore focus to the toggle for keyboard users.
  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        setOpen(false);
        toggleRef.current?.focus();
      }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [open]);

  const closePanel = React.useCallback(() => {
    setOpen(false);
    toggleRef.current?.focus();
  }, []);

  const set = <K extends keyof ManagerDecisionValues>(key: K, val: ManagerDecisionValues[K]) => {
    if (key === "stealMinOfferPct" && typeof val === "number") {
      // Keep aiStealThreshold ≤ stealMinOfferPct when user lowers the offer threshold.
      const newOffer = val as number;
      const clampedAi = Math.min(values.aiStealThreshold, newOffer);
      onChange({ ...values, stealMinOfferPct: newOffer, aiStealThreshold: clampedAi });
      return;
    }
    onChange({ ...values, [key]: val });
  };

  /** First click on "Reset to defaults" enters confirmation mode. */
  const handleResetClick = () => {
    setConfirmReset(true);
  };

  const atDefaults = isAtDefaults(values);
  const stealDisabled = !values.stealEnabled;
  const toggleLabel = spectatorMode ? "⚙️ Simulation Style" : "⚙️ Decision Tuning";
  const panelTitle = spectatorMode ? "AI Simulation Style" : "Manager & AI Decision Values";

  return (
    <div data-testid="manager-decision-tuning-container">
      <DecisionTuningToggle
        ref={toggleRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        data-testid="manager-decision-tuning-toggle"
      >
        {toggleLabel}
        {atDefaults ? " · defaults" : ""} {open ? "▲" : "▼"}
      </DecisionTuningToggle>

      {open && (
        <>
          <DecisionTuningBackdrop
            as="button"
            type="button"
            aria-label="Close Decision Tuning panel"
            onClick={closePanel}
          />
          {/*
           * TODO (accessibility): A full focus trap is recommended for aria-modal dialogs
           * (WCAG APG dialog pattern). Currently focus is moved into the dialog on open
           * and restored on close, but keyboard users can Tab out of the panel without
           * dismissing it. A future pass should wrap the panel content in a focus-trap
           * library or a custom useFocusTrap hook.
           */}
          <DecisionTuningPanel
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            data-testid="manager-decision-tuning-panel"
          >
            <DecisionPanelTitleRow>
              <DecisionPanelTitle id={titleId}>{panelTitle}</DecisionPanelTitle>
              <DecisionPanelClose
                ref={closeBtnRef}
                type="button"
                aria-label="Close Decision Tuning panel"
                onClick={closePanel}
                data-testid="manager-decision-tuning-close"
              >
                ✕
              </DecisionPanelClose>
            </DecisionPanelTitleRow>

            {spectatorMode ? (
              <>
                {/* ── AI steal threshold (spectator-only) ──────────────── */}
                <DecisionPanelSection>
                  <DecisionRow>
                    <DecisionRowLabel htmlFor="ai-steal-threshold">
                      AI steal threshold
                      <TouchTooltip label="Minimum steal success % for the AI to attempt a steal." />
                    </DecisionRowLabel>
                    <input
                      id="ai-steal-threshold"
                      type="range"
                      min={STEAL_PCT_MIN}
                      max={STEAL_PCT_MAX}
                      step={1}
                      value={values.aiStealThreshold}
                      onChange={(e) => set("aiStealThreshold", Number(e.target.value))}
                      aria-label="AI steal threshold"
                      data-testid="ai-steal-threshold-slider"
                    />
                    <DecisionRowValue data-testid="ai-steal-threshold-value">
                      {values.aiStealThreshold}%
                    </DecisionRowValue>
                  </DecisionRow>
                </DecisionPanelSection>
              </>
            ) : (
              <>
                {/* ── Steal ──────────────────────────────────────────────── */}
                <DecisionPanelSection>
                  {/* Master switch lives at the top of its dependent-sliders section
                    so the reading order matches dependency order. */}
                  <DecisionToggleRow>
                    <label htmlFor="steal-enabled">
                      Steal attempts
                      <TouchTooltip label="Master switch for stolen-base attempts. Off = neither you nor the AI is ever offered or attempts a steal (team-wide stop sign). Disables the two steal-threshold sliders below." />
                    </label>
                    <input
                      id="steal-enabled"
                      type="checkbox"
                      checked={values.stealEnabled}
                      onChange={(e) => set("stealEnabled", e.target.checked)}
                      data-testid="steal-enabled-toggle"
                    />
                  </DecisionToggleRow>

                  <DecisionRow $disabled={stealDisabled}>
                    <DecisionRowLabel htmlFor="steal-min-offer-pct">
                      Steal offer threshold
                      <TouchTooltip label="Minimum steal success % for you to be prompted. Lower = offer more steals." />
                    </DecisionRowLabel>
                    <input
                      id="steal-min-offer-pct"
                      type="range"
                      min={STEAL_PCT_MIN}
                      max={STEAL_PCT_MAX}
                      step={1}
                      value={values.stealMinOfferPct}
                      onChange={(e) => set("stealMinOfferPct", Number(e.target.value))}
                      aria-label="Steal offer threshold"
                      // aria-disabled omitted: the `disabled` HTML attribute already communicates
                      // disabled state to AT. aria-disabled is only needed when preserving keyboard
                      // focus while visually indicating disabled state, which is not the intent here.
                      disabled={stealDisabled}
                      data-testid="manager-steal-min-pct-slider"
                    />
                    <DecisionRowValue data-testid="manager-steal-min-pct-value">
                      {values.stealMinOfferPct}%
                    </DecisionRowValue>
                  </DecisionRow>

                  <DecisionRow $disabled={stealDisabled}>
                    <DecisionRowLabel htmlFor="ai-steal-threshold">
                      AI steal threshold
                      <TouchTooltip label="Minimum steal success % for the AI to attempt a steal. Must be ≤ offer threshold." />
                    </DecisionRowLabel>
                    <input
                      id="ai-steal-threshold"
                      type="range"
                      min={STEAL_PCT_MIN}
                      max={values.stealMinOfferPct}
                      step={1}
                      value={values.aiStealThreshold}
                      onChange={(e) => set("aiStealThreshold", Number(e.target.value))}
                      aria-label="AI steal threshold"
                      // aria-disabled omitted: same reason as steal-min-offer-pct above.
                      disabled={stealDisabled}
                      data-testid="ai-steal-threshold-slider"
                    />
                    <DecisionRowValue data-testid="ai-steal-threshold-value">
                      {values.aiStealThreshold}%
                    </DecisionRowValue>
                  </DecisionRow>
                </DecisionPanelSection>

                {/* ── Tactical toggles ──────────────────────────────────── */}
                <DecisionPanelSection>
                  <DecisionToggleRow>
                    <label htmlFor="bunt-enabled">
                      Sacrifice bunt
                      <TouchTooltip label="Offer / attempt sacrifice bunt only when tied or trailing in late close games (within 2 runs)." />
                    </label>
                    <input
                      id="bunt-enabled"
                      type="checkbox"
                      checked={values.buntEnabled}
                      onChange={(e) => set("buntEnabled", e.target.checked)}
                      data-testid="bunt-enabled-toggle"
                    />
                  </DecisionToggleRow>

                  <DecisionToggleRow>
                    <label htmlFor="ibb-enabled">
                      Intentional walk (IBB)
                      <TouchTooltip label="Offer / attempt intentional walk: 1st base open, 2 outs, late inning, close game." />
                    </label>
                    <input
                      id="ibb-enabled"
                      type="checkbox"
                      checked={values.ibbEnabled}
                      onChange={(e) => set("ibbEnabled", e.target.checked)}
                      data-testid="ibb-enabled-toggle"
                    />
                  </DecisionToggleRow>

                  <DecisionToggleRow>
                    <label htmlFor="pinch-hitter-enabled">
                      Pinch hitter
                      <TouchTooltip label="Offer / attempt pinch hitter substitution in late innings with runners on base." />
                    </label>
                    <input
                      id="pinch-hitter-enabled"
                      type="checkbox"
                      checked={values.pinchHitterEnabled}
                      onChange={(e) => set("pinchHitterEnabled", e.target.checked)}
                      data-testid="pinch-hitter-enabled-toggle"
                    />
                  </DecisionToggleRow>

                  <DecisionToggleRow>
                    <label htmlFor="defensive-shift-enabled">
                      Defensive shift
                      <TouchTooltip label="Offer / apply defensive shift (pre-2023 rules). Off = 2023 MLB shift ban." />
                    </label>
                    <input
                      id="defensive-shift-enabled"
                      type="checkbox"
                      checked={values.defensiveShiftEnabled}
                      onChange={(e) => set("defensiveShiftEnabled", e.target.checked)}
                      data-testid="defensive-shift-enabled-toggle"
                    />
                  </DecisionToggleRow>

                  <DecisionToggleRow>
                    <label htmlFor="challenges-enabled">
                      Ball/strike challenges
                      <TouchTooltip label="Each team can challenge the umpire's ball and strike calls. You start with 2 and keep the ones you win. Off = every call stands." />
                    </label>
                    <input
                      id="challenges-enabled"
                      type="checkbox"
                      checked={values.challengesEnabled}
                      onChange={(e) => set("challengesEnabled", e.target.checked)}
                      data-testid="challenges-enabled-toggle"
                    />
                  </DecisionToggleRow>
                </DecisionPanelSection>
              </>
            )}

            {/* ── AI pitching aggressiveness ─────────────────────────── */}
            <DecisionPanelSection>
              <DecisionRow>
                <DecisionRowLabel htmlFor="ai-pitching-aggressiveness">
                  AI pitching aggressiveness
                  <TouchTooltip label="0 = old-school (complete games), 50 = modern MLB, 100 = bullpen-first." />
                </DecisionRowLabel>
                {/*
                 * datalist provides semantic tick marks at the three named
                 * positions (Old-school / Modern / Bullpen) without replacing
                 * the free-range slider. Labels match the DecisionRowValue display so
                 * users see consistent terminology at the tick anchors.
                 * Browser support is ≥ Chrome 20, Firefox 4, Safari 12.1.
                 */}
                <datalist id="ai-pitching-aggressiveness-ticks">
                  <option value="0" label="Old-school" />
                  <option value="50" label="Modern" />
                  <option value="100" label="Bullpen" />
                </datalist>
                {/*
                 * Visually-hidden fallback description for the three anchor points.
                 * datalist tick labels are not reliably exposed by all screen readers,
                 * so aria-describedby on the slider references this text to ensure
                 * the Old-school / Modern / Bullpen scale is always discoverable via AT.
                 */}
                <span
                  id={pitchingTicksHintId}
                  style={{
                    position: "absolute",
                    width: "1px",
                    height: "1px",
                    padding: 0,
                    margin: "-1px",
                    overflow: "hidden",
                    clip: "rect(0,0,0,0)",
                    whiteSpace: "nowrap",
                    border: 0,
                  }}
                >
                  Scale: 0 = Old-school (complete games), 50 = Modern MLB, 100 = Bullpen-first
                </span>
                <input
                  id="ai-pitching-aggressiveness"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  list="ai-pitching-aggressiveness-ticks"
                  value={values.aiPitchingChangeAggressiveness}
                  onChange={(e) => set("aiPitchingChangeAggressiveness", Number(e.target.value))}
                  aria-label="AI pitching change aggressiveness"
                  aria-describedby={pitchingTicksHintId}
                  data-testid="ai-pitching-aggressiveness-slider"
                />
                <DecisionRowValue data-testid="ai-pitching-aggressiveness-value">
                  {/*
                  Modern label deadband (see MODERN_DEADBAND constant): anything
                  within ±MODERN_DEADBAND of the default 50 reads as "Modern" so
                  small slider nudges don't flip the label. Below the band =
                  Old-school; above the band = Bullpen.
                */}
                  {Math.abs(
                    values.aiPitchingChangeAggressiveness -
                      DEFAULT_MANAGER_DECISION_VALUES.aiPitchingChangeAggressiveness,
                  ) <= MODERN_DEADBAND
                    ? `Modern (${values.aiPitchingChangeAggressiveness})`
                    : values.aiPitchingChangeAggressiveness <
                        DEFAULT_MANAGER_DECISION_VALUES.aiPitchingChangeAggressiveness
                      ? `Old-school (${values.aiPitchingChangeAggressiveness})`
                      : `Bullpen (${values.aiPitchingChangeAggressiveness})`}
                </DecisionRowValue>
              </DecisionRow>
            </DecisionPanelSection>

            {/*
             * Footer — contains the reset action. On mobile, safe-area-inset-bottom
             * padding ensures the buttons sit above the home-indicator bar on
             * notched/swipe-gesture iPhones.
             */}
            <DecisionPanelFooter>
              {confirmReset ? (
                <DecisionResetConfirmRow data-testid="manager-decision-tuning-reset-confirm-row">
                  <span>Reset to defaults?</span>
                  <button
                    type="button"
                    onClick={() => {
                      onReset();
                      setConfirmReset(false);
                    }}
                    data-testid="manager-decision-tuning-reset-confirm"
                  >
                    Yes, reset
                  </button>
                  {/* autoFocus so keyboard users land on the safe option when
                       the confirm row mounts (WCAG 2.4.3 focus order).
                       onClick restores focus to the reset button so the
                       dismiss cycle completes cleanly for keyboard users.
                       NOTE: autoFocus fails silently if this component is ever
                       made lazy-loaded and the button mounts during a Suspense
                       fallback phase. If that happens, replace autoFocus with a
                       useEffect-based focus call to preserve the a11y contract. */}
                  <button
                    type="button"
                    autoFocus
                    onClick={() => {
                      setConfirmReset(false);
                      // Restore focus to the reset button after the confirm row
                      // unmounts so keyboard users don't lose their place.
                      // Track the timer so it can be cancelled if the panel
                      // unmounts before the 0 ms delay fires.
                      if (focusTimerRef.current !== null) clearTimeout(focusTimerRef.current);
                      focusTimerRef.current = setTimeout(() => {
                        focusTimerRef.current = null;
                        resetBtnRef.current?.focus();
                      }, 0);
                    }}
                    data-testid="manager-decision-tuning-reset-cancel"
                  >
                    Cancel
                  </button>
                </DecisionResetConfirmRow>
              ) : (
                <DecisionResetButton
                  ref={resetBtnRef}
                  type="button"
                  onClick={handleResetClick}
                  data-testid="manager-decision-tuning-reset"
                >
                  Reset to defaults
                </DecisionResetButton>
              )}
            </DecisionPanelFooter>
          </DecisionTuningPanel>
        </>
      )}
    </div>
  );
};

export default ManagerDecisionValuesPanel;
