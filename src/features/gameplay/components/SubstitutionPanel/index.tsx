import * as React from "react";

import type { TeamCustomPlayerOverrides } from "@feat/gameplay/context/index";

import {
  ActionButton,
  CloseButton,
  EmptyNote,
  FatigueLabel,
  Panel,
  PanelHeader,
  PanelTitle,
  Row,
  Section,
  SectionTitle,
  SelectField,
} from "./styles";

type SubstitutePayload =
  | { kind: "batter"; lineupIdx: number; benchPlayerId: string }
  | { kind: "pitcher"; pitcherIdx: number };

/** Role eligibility for a pitcher: SP = starter, RP = reliever, SP/RP = both. */
export type PitchingRole = "SP" | "RP" | "SP/RP";

type Props = {
  teamName: string;
  lineupOrder: string[];
  lineupPositions?: string[];
  baseRunnerIds?: readonly (string | null)[];
  rosterBench: string[];
  rosterPitchers: string[];
  activePitcherIdx: number;
  playerOverrides: TeamCustomPlayerOverrides;
  /** Player IDs that have been substituted out (no-reentry). */
  substitutedOut?: string[];
  /** Map from pitcher ID to their role eligibility. Used to filter reliever candidates. */
  pitcherRoles?: Record<string, PitchingRole>;
  /** Batters faced by the current pitcher (for fatigue display). */
  pitcherBattersFaced?: number;
  onSubstitute: (payload: SubstitutePayload) => void;
  onClose: () => void;
};

const getPlayerName = (id: string, overrides: TeamCustomPlayerOverrides): string =>
  overrides[id]?.nickname ?? id.slice(0, 8);

const getPlayerLabel = (
  id: string,
  overrides: TeamCustomPlayerOverrides,
  assignedPosition?: string,
): string => {
  const name = getPlayerName(id, overrides);
  const pos = assignedPosition || overrides[id]?.position;
  return pos ? `${name} (${pos})` : name;
};

/** Returns true if a pitcher with the given role can be used as an in-game reliever. */
const isRelieverEligible = (role?: PitchingRole): boolean =>
  role === "RP" || role === "SP/RP" || role === undefined;

/** Fatigue threshold above which a pitching change is strongly recommended. */
const FATIGUE_HIGH = 18;
const FATIGUE_MED = 12;

const SubstitutionPanel: React.FunctionComponent<Props> = ({
  teamName,
  lineupOrder,
  lineupPositions,
  baseRunnerIds = [],
  rosterBench,
  rosterPitchers,
  activePitcherIdx,
  playerOverrides,
  substitutedOut = [],
  pitcherRoles = {},
  pitcherBattersFaced = 0,
  onSubstitute,
  onClose,
}) => {
  // Filter bench to only players who haven't been substituted out (no-reentry).
  const eligibleBench = rosterBench.filter((id) => !substitutedOut.includes(id));
  // Preserve selected identities if a roster refresh reorders the choices.
  // The reducer receives current indices only when the manager confirms.
  const [outgoing, setOutgoing] = React.useState(lineupOrder[0]);
  const [incoming, setIncoming] = React.useState(eligibleBench[0]);
  const selectedLineupIdx = Math.max(0, lineupOrder.indexOf(outgoing));
  const selectedBenchId = eligibleBench.includes(incoming) ? incoming : eligibleBench[0];
  const occupiedBase = (id: string) => ["1st", "2nd", "3rd"][baseRunnerIds.indexOf(id)];
  const selectedBase = occupiedBase(lineupOrder[selectedLineupIdx]);
  const hasBench = eligibleBench.length > 0;
  const currentPitcherId = rosterPitchers[activePitcherIdx] ?? "";
  // Only show reliever-eligible pitchers that haven't been substituted out.
  const availablePitcherOptions = rosterPitchers
    .map((id, i) => ({ id, idx: i }))
    .filter(
      ({ id, idx }) =>
        idx !== activePitcherIdx &&
        !substitutedOut.includes(id) &&
        isRelieverEligible(pitcherRoles[id]),
    );
  const [pitcher, setPitcher] = React.useState(availablePitcherOptions[0]?.id);
  const replacement =
    availablePitcherOptions.find(({ id }) => id === pitcher) ?? availablePitcherOptions[0];

  // Fatigue UI: show the current pitcher's batters-faced and a warning if high.
  const fatigueLevel =
    pitcherBattersFaced >= FATIGUE_HIGH
      ? "high"
      : pitcherBattersFaced >= FATIGUE_MED
        ? "medium"
        : "low";

  const handleBatterSub = () => {
    if (!lineupOrder[selectedLineupIdx] || !selectedBenchId) return;
    onSubstitute({ kind: "batter", lineupIdx: selectedLineupIdx, benchPlayerId: selectedBenchId });
  };

  const handlePitcherChange = () => {
    if (replacement) onSubstitute({ kind: "pitcher", pitcherIdx: replacement.idx });
  };

  return (
    <Panel data-testid="substitution-panel">
      <PanelHeader>
        <PanelTitle>🔄 {teamName} Substitutions</PanelTitle>
        <CloseButton type="button" onClick={onClose} aria-label="Close substitution panel">
          ✕
        </CloseButton>
      </PanelHeader>

      <Section>
        <SectionTitle aria-live="polite">
          {selectedBase ? `Pinch runner on ${selectedBase}` : "Batter Substitution"}
        </SectionTitle>
        {hasBench ? (
          <Row>
            <SelectField
              value={selectedLineupIdx}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                setOutgoing(lineupOrder[Number(e.target.value)])
              }
              aria-label="Player to replace"
            >
              {lineupOrder.map((id, i) => (
                <option key={id} value={i}>
                  {i + 1}. {getPlayerLabel(id, playerOverrides, lineupPositions?.[i])}
                  {occupiedBase(id) && ` · on ${occupiedBase(id)}`}
                </option>
              ))}
            </SelectField>
            <SelectField
              value={selectedBenchId}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setIncoming(e.target.value)}
              aria-label="Bench player to bring in"
            >
              {eligibleBench.map((id) => (
                <option key={id} value={id}>
                  {getPlayerLabel(id, playerOverrides)}
                </option>
              ))}
            </SelectField>
            <ActionButton
              type="button"
              onClick={handleBatterSub}
              disabled={!selectedBenchId || !lineupOrder[selectedLineupIdx]}
            >
              Sub In
            </ActionButton>
          </Row>
        ) : (
          <EmptyNote>No bench players available.</EmptyNote>
        )}
      </Section>

      <Section>
        <SectionTitle>Pitching Change</SectionTitle>
        {rosterPitchers.length > 0 ? (
          <>
            <Row>
              <span style={{ fontSize: "12px", color: "#a0b4d0" }}>
                Current: {getPlayerLabel(currentPitcherId, playerOverrides)}
              </span>
              {pitcherBattersFaced > 0 && (
                <FatigueLabel data-testid="fatigue-label" $level={fatigueLevel}>
                  {pitcherBattersFaced} BF
                  {fatigueLevel === "high" ? " ⚠ tired" : fatigueLevel === "medium" ? " ~" : ""}
                </FatigueLabel>
              )}
            </Row>
            {replacement ? (
              <Row>
                <SelectField
                  value={replacement.idx}
                  onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                    setPitcher(rosterPitchers[Number(e.target.value)])
                  }
                  aria-label="Replacement pitcher"
                >
                  {availablePitcherOptions.map(({ id, idx }) => (
                    <option key={id} value={idx}>
                      {getPlayerLabel(id, playerOverrides)}
                      {pitcherRoles[id] ? ` [${pitcherRoles[id]}]` : ""}
                    </option>
                  ))}
                </SelectField>
                <ActionButton type="button" onClick={handlePitcherChange}>
                  Change Pitcher
                </ActionButton>
              </Row>
            ) : (
              <EmptyNote>No eligible relievers available.</EmptyNote>
            )}
          </>
        ) : (
          <EmptyNote>No pitchers on roster.</EmptyNote>
        )}
      </Section>
    </Panel>
  );
};

export default SubstitutionPanel;
