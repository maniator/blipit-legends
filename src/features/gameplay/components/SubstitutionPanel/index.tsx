import * as React from "react";

import type { PlayerCustomization, TeamCustomPlayerOverrides } from "@feat/gameplay/context/index";
import Icon from "@shared/components/Icon";
import { restOf } from "@shared/components/StatusPill/restOf";
import { theme } from "@shared/theme";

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
  | { kind: "batter"; lineupIdx: number; benchPlayerId: string; runnerId?: string }
  | { kind: "pitcher"; pitcherIdx: number };

/** Role eligibility for a pitcher: SP = starter, RP = reliever, SP/RP = both. */
export type PitchingRole = "SP" | "RP" | "SP/RP";

type Props = {
  teamName: string;
  lineupOrder: string[];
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
  /** Player on each base, 1st to 3rd, while this team bats. Null where nobody known stands. */
  runnerIds?: (string | null)[];
  /** Why nobody can be substituted yet; null when they can. */
  waitReason?: string | null;
  onSubstitute: (payload: SubstitutePayload) => void;
  onClose: () => void;
};

const getPlayerName = (id: string, overrides: TeamCustomPlayerOverrides): string =>
  overrides[id]?.nickname ?? id.slice(0, 8);

const getPlayerLabel = (id: string, overrides: TeamCustomPlayerOverrides): string => {
  const name = getPlayerName(id, overrides);
  const pos = overrides[id]?.position;
  return pos ? `${name} (${pos})` : name;
};

/** How rested a pitcher is before a league game, in the words of the team page. */
const restNote = ({ condition, startsSoon }: PlayerCustomization = {}): string => {
  if (condition === undefined) return "";
  return `, ${restOf(condition)}${startsSoon ? ", starts soon" : ""}`;
};

const BASE_NAMES = ["1st", "2nd", "3rd"];

/** Speed is what a manager looks at when choosing a runner. */
const getRunnerLabel = (id: string, overrides: TeamCustomPlayerOverrides): string => {
  const speed = overrides[id]?.speedMod ?? 0;
  return `${getPlayerLabel(id, overrides)}, speed ${speed > 0 ? "+" : ""}${speed}`;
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
  rosterBench,
  rosterPitchers,
  activePitcherIdx,
  playerOverrides,
  substitutedOut = [],
  pitcherRoles = {},
  pitcherBattersFaced = 0,
  runnerIds = [],
  waitReason = null,
  onSubstitute,
  onClose,
}) => {
  // Filter bench to only players who haven't been substituted out (no-reentry).
  const eligibleBench = rosterBench.filter((id) => !substitutedOut.includes(id));
  const [selectedLineupIdx, setSelectedLineupIdx] = React.useState(0);
  const [selectedBenchId, setSelectedBenchId] = React.useState(eligibleBench[0] ?? "");
  const [selectedPitcherIdx, setSelectedPitcherIdx] = React.useState<number>(() => {
    const alt = rosterPitchers.findIndex(
      (id, i) => i !== activePitcherIdx && isRelieverEligible(pitcherRoles[id]),
    );
    return alt >= 0 ? alt : activePitcherIdx;
  });

  // Re-clamp lineup index when lineup length changes (e.g. team change or substitution).
  React.useEffect(() => {
    setSelectedLineupIdx((prev) => {
      if (lineupOrder.length === 0) return 0;
      const max = lineupOrder.length - 1;
      return prev > max ? max : prev < 0 ? 0 : prev;
    });
  }, [lineupOrder.length]);

  // Re-sync bench selection when bench roster changes.
  React.useEffect(() => {
    setSelectedBenchId(() => {
      if (eligibleBench.length === 0) return "";
      return eligibleBench[0];
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rosterBench, substitutedOut]);

  // Re-sync pitcher selection when pitcher roster, active pitcher, or roles change.
  React.useEffect(() => {
    setSelectedPitcherIdx(() => {
      const alt = rosterPitchers.findIndex(
        (id, i) =>
          i !== activePitcherIdx &&
          !substitutedOut.includes(id) &&
          isRelieverEligible(pitcherRoles[id]),
      );
      return alt >= 0 ? alt : activePitcherIdx;
    });
  }, [rosterPitchers, activePitcherIdx, substitutedOut, pitcherRoles]);

  const hasBench = eligibleBench.length > 0;
  const runners = runnerIds.flatMap((id, base) => {
    const lineupIdx = id ? lineupOrder.indexOf(id) : -1;
    return id && lineupIdx >= 0 ? [{ id, base, lineupIdx }] : [];
  });
  // The lead runner is the usual one to replace. The game may go on while the panel is open, and a
  // substitution is final, so once that runner has left the bases the manager chooses again.
  const [selectedRunnerId, setSelectedRunnerId] = React.useState(
    runners[runners.length - 1]?.id ?? "",
  );
  const selectedRunner = runners.find(({ id }) => id === selectedRunnerId);
  const [chosenPinchRunnerId, setChosenPinchRunnerId] = React.useState("");
  const speedOf = (id: string): number => playerOverrides[id]?.speedMod ?? 0;
  const runnerBench = [...eligibleBench].sort((a, b) => speedOf(b) - speedOf(a));
  // Starts on the fastest. A player chosen here who then goes in elsewhere is chosen again too.
  const pinchRunnerId = chosenPinchRunnerId === "" ? (runnerBench[0] ?? "") : chosenPinchRunnerId;
  const benchRunnerReady = eligibleBench.includes(pinchRunnerId);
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
  const hasPitcherReplacement = availablePitcherOptions.length > 0;

  // Fatigue UI: show the current pitcher's batters-faced and a warning if high.
  const fatigueLevel =
    pitcherBattersFaced >= FATIGUE_HIGH
      ? "high"
      : pitcherBattersFaced >= FATIGUE_MED
        ? "medium"
        : "low";

  const handleBatterSub = () => {
    if (waitReason) return;
    if (!hasBench || !selectedBenchId) return;
    onSubstitute({ kind: "batter", lineupIdx: selectedLineupIdx, benchPlayerId: selectedBenchId });
  };

  const handleRunnerSub = () => {
    if (waitReason || !selectedRunner || !benchRunnerReady) return;
    onSubstitute({
      kind: "batter",
      lineupIdx: selectedRunner.lineupIdx,
      benchPlayerId: pinchRunnerId,
      runnerId: selectedRunner.id,
    });
  };

  const handlePitcherChange = () => {
    if (waitReason) return;
    if (!hasPitcherReplacement) return;
    onSubstitute({ kind: "pitcher", pitcherIdx: selectedPitcherIdx });
  };

  return (
    <Panel data-testid="substitution-panel">
      <PanelHeader>
        <PanelTitle>
          <Icon name="substitution" /> {teamName} Substitutions
        </PanelTitle>
        <CloseButton type="button" onClick={onClose} aria-label="Close substitution panel">
          <Icon name="close" />
        </CloseButton>
      </PanelHeader>

      {waitReason && (
        <EmptyNote role="status" data-testid="substitution-wait">
          {waitReason}
        </EmptyNote>
      )}

      <Section>
        <SectionTitle>Batter Substitution</SectionTitle>
        {hasBench ? (
          <Row>
            <SelectField
              value={selectedLineupIdx}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                setSelectedLineupIdx(Number(e.target.value))
              }
              aria-label="Player to replace"
            >
              {lineupOrder.map((id, i) => (
                <option key={id} value={i}>
                  {i + 1}. {getPlayerLabel(id, playerOverrides)}
                </option>
              ))}
            </SelectField>
            <SelectField
              value={selectedBenchId}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                setSelectedBenchId(e.target.value)
              }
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
              disabled={!selectedBenchId || waitReason !== null}
            >
              Sub In
            </ActionButton>
          </Row>
        ) : (
          <EmptyNote>No bench players available.</EmptyNote>
        )}
      </Section>

      {hasBench && runners.length > 0 && (
        <Section>
          <SectionTitle>Pinch Runner</SectionTitle>
          <Row $stacks>
            <SelectField
              value={selectedRunner?.id ?? ""}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                setSelectedRunnerId(e.target.value)
              }
              aria-label="Runner to replace"
            >
              {!selectedRunner && <option value="">Choose a runner</option>}
              {runners.map(({ id, base }) => (
                <option key={id} value={id}>
                  {BASE_NAMES[base]}: {getRunnerLabel(id, playerOverrides)}
                </option>
              ))}
            </SelectField>
            <SelectField
              value={benchRunnerReady ? pinchRunnerId : ""}
              onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                setChosenPinchRunnerId(e.target.value)
              }
              aria-label="Bench player to run"
            >
              {!benchRunnerReady && <option value="">Choose a player</option>}
              {runnerBench.map((id) => (
                <option key={id} value={id}>
                  {getRunnerLabel(id, playerOverrides)}
                </option>
              ))}
            </SelectField>
            <ActionButton
              type="button"
              onClick={handleRunnerSub}
              disabled={!!waitReason || !selectedRunner || !benchRunnerReady}
            >
              Send In to Run
            </ActionButton>
          </Row>
        </Section>
      )}

      <Section>
        <SectionTitle>Pitching Change</SectionTitle>
        {rosterPitchers.length > 0 ? (
          <>
            <Row>
              <span style={{ fontSize: "12px", color: theme.colors.textFaint }}>
                Current: {getPlayerLabel(currentPitcherId, playerOverrides)}
              </span>
              {pitcherBattersFaced > 0 && (
                <FatigueLabel data-testid="fatigue-label" $level={fatigueLevel}>
                  {pitcherBattersFaced} BF
                  {fatigueLevel === "high" && (
                    <>
                      {" "}
                      <Icon name="warning" /> tired
                    </>
                  )}
                  {fatigueLevel === "medium" && " ~"}
                </FatigueLabel>
              )}
            </Row>
            {hasPitcherReplacement ? (
              <Row>
                <SelectField
                  value={selectedPitcherIdx}
                  onChange={(e: React.ChangeEvent<HTMLSelectElement>) =>
                    setSelectedPitcherIdx(Number(e.target.value))
                  }
                  aria-label="Replacement pitcher"
                >
                  {availablePitcherOptions.map(({ id, idx }) => (
                    <option key={id} value={idx}>
                      {getPlayerLabel(id, playerOverrides)}
                      {pitcherRoles[id] ? ` [${pitcherRoles[id]}]` : ""}
                      {restNote(playerOverrides[id])}
                    </option>
                  ))}
                </SelectField>
                <ActionButton
                  type="button"
                  onClick={handlePitcherChange}
                  disabled={waitReason !== null}
                >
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
