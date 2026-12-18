import * as React from "react";

import type { PinchHitterCandidate, Strategy } from "@feat/gameplay/context/index";

import { ActionButton, Odds, Prompt, SkipButton } from "./styles";

export interface HitterSelection {
  candidate?: PinchHitterCandidate;
  selectCandidate: (candidate?: PinchHitterCandidate) => void;
}

type Props = {
  candidates: PinchHitterCandidate[];
  selection?: HitterSelection;
  teamIdx: 0 | 1;
  lineupIdx: number;
  pitcherHandedness?: "R" | "L";
  currentBatterMatchupDeltaPct?: number;
  currentBatterPlateAppearances?: number;
  currentBatterFatigueContactPenalty?: number;
  currentBatterFatiguePowerPenalty?: number;
  onSkip: () => void;
  onDispatch: (action: { type: string; payload?: unknown }) => void;
};

const PinchHitterDecisionButtons: React.FunctionComponent<Props> = ({
  candidates,
  selection,
  teamIdx,
  lineupIdx,
  pitcherHandedness,
  currentBatterMatchupDeltaPct,
  currentBatterPlateAppearances,
  currentBatterFatigueContactPenalty,
  currentBatterFatiguePowerPenalty,
  onSkip,
  onDispatch,
}) => {
  const [localCandidate, setLocalCandidate] = React.useState<PinchHitterCandidate>();
  const { candidate, selectCandidate } = selection ?? {
    candidate: localCandidate,
    selectCandidate: setLocalCandidate,
  };

  if (candidates.length === 0) {
    return (
      <>
        <Prompt>Send up a pinch hitter? Pick a strategy:</Prompt>
        {(["contact", "patient", "power", "aggressive", "balanced"] as Strategy[]).map((s) => (
          <ActionButton
            key={s}
            onClick={() => onDispatch({ type: "set_pinch_hitter_strategy", payload: s })}
          >
            {s.charAt(0).toUpperCase() + s.slice(1)}
          </ActionButton>
        ))}
        <SkipButton onClick={onSkip}>Skip</SkipButton>
      </>
    );
  }

  // A new decision owns a new candidate list, even when player IDs recur.
  const selectedCandidate = candidate && candidates.includes(candidate) ? candidate : candidates[0];
  const selectedCandidateId = selectedCandidate.id;
  const handleConfirm = () => {
    if (!selectedCandidateId) return;
    onDispatch({
      type: "make_substitution",
      payload: { teamIdx, kind: "batter", lineupIdx, benchPlayerId: selectedCandidateId },
    });
    onDispatch({ type: "set_pinch_hitter_strategy", payload: "contact" });
  };

  const candidateLabel = (c: PinchHitterCandidate) => {
    const name = c.position ? `${c.name} (${c.position})` : c.name;
    const effectiveContact = c.effectiveContactMod ?? c.contactMod;
    const effectivePower = c.effectivePowerMod ?? c.powerMod;
    const pa = c.plateAppearances ?? 0;
    const fatigue = (c.fatigueContactPenalty ?? 0) + (c.fatiguePowerPenalty ?? 0);
    return `${name} [C ${effectiveContact >= 0 ? "+" : ""}${effectiveContact}, P ${effectivePower >= 0 ? "+" : ""}${effectivePower}, PA ${pa}${fatigue > 0 ? `, fatigue -${fatigue}` : ""}]`;
  };
  const formatPct = (value: number) => `${value >= 0 ? "+" : ""}${value}%`;

  return (
    <>
      <Prompt>
        Send up a pinch hitter{pitcherHandedness ? ` vs ${pitcherHandedness}HP` : ""}:
      </Prompt>
      {currentBatterMatchupDeltaPct !== undefined && (
        <Odds>Current batter platoon edge: {formatPct(currentBatterMatchupDeltaPct)}</Odds>
      )}
      {currentBatterPlateAppearances !== undefined && (
        <Odds>Current batter workload: {currentBatterPlateAppearances} PA</Odds>
      )}
      {(currentBatterFatigueContactPenalty ?? 0) > 0 && (
        <Odds>Current batter fatigue: contact -{currentBatterFatigueContactPenalty}</Odds>
      )}
      {(currentBatterFatiguePowerPenalty ?? 0) > 0 && (
        <Odds>Current batter fatigue: power -{currentBatterFatiguePowerPenalty}</Odds>
      )}
      {selectedCandidate?.matchupDeltaPct !== undefined && (
        <Odds>Selected hitter platoon edge: {formatPct(selectedCandidate.matchupDeltaPct)}</Odds>
      )}
      {selectedCandidate && (
        <Odds>
          Selected hitter workload: {selectedCandidate.plateAppearances ?? 0} PA
          {((selectedCandidate.fatigueContactPenalty ?? 0) > 0 ||
            (selectedCandidate.fatiguePowerPenalty ?? 0) > 0) &&
            ` (contact -${selectedCandidate.fatigueContactPenalty ?? 0}, power -${selectedCandidate.fatiguePowerPenalty ?? 0})`}
        </Odds>
      )}
      <select
        value={selectedCandidateId}
        onChange={(e) => selectCandidate(candidates.find((c) => c.id === e.target.value))}
        aria-label="Select pinch hitter"
        data-testid="pinch-hitter-select"
      >
        {candidates.map((c) => (
          <option key={c.id} value={c.id}>
            {candidateLabel(c)}
            {c.matchupDeltaPct !== undefined
              ? ` [${c.matchupDeltaPct >= 0 ? "+" : ""}${c.matchupDeltaPct}%]`
              : ""}
          </option>
        ))}
      </select>
      <ActionButton onClick={handleConfirm} disabled={!selectedCandidateId}>
        Send up pinch hitter
      </ActionButton>
      <SkipButton onClick={onSkip}>Skip</SkipButton>
    </>
  );
};

export default PinchHitterDecisionButtons;
