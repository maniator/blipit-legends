import * as React from "react";

import { decisionEnded } from "@feat/gameplay/analytics/managerDecisions";
import { reportCommand } from "@feat/gameplay/analytics/timePlayed";
import StrategyPicker from "@feat/gameplay/components/StrategyPicker";
import type { PitchingRole } from "@feat/gameplay/components/SubstitutionPanel";
import SubstitutionPanel from "@feat/gameplay/components/SubstitutionPanel";
import { useGameContext } from "@feat/gameplay/context/index";
import { Strategy } from "@feat/gameplay/context/index";
import { usePresentationGate } from "@feat/gameplay/context/presentation";
import Icon from "@shared/components/Icon";
import { useTeamWithRoster } from "@shared/hooks/useTeamWithRoster";

import { SrOnly } from "../LineScore/styles";
import { NotifBadge, Select, SubButton, ToggleLabel } from "./styles";

type Props = {
  managerMode: boolean;
  strategy: Strategy;
  managedTeam: 0 | 1;
  teams: string[];
  notifPermission: NotificationPermission | "unavailable";
  gameStarted?: boolean;
  gameOver?: boolean;
  onManagerModeChange: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onStrategyChange: (strategy: Strategy) => void;
  onManagedTeamChange: (e: React.ChangeEvent<HTMLSelectElement>) => void;
  onRequestNotifPermission: () => void;
  onSubstituted?: () => void;
  /** A league game stays with the team that was picked before it started. */
  teamLocked?: boolean;
};

/** The strategy picker, told when a timed question is waiting. */
const GameStrategyPicker: React.FunctionComponent<
  Omit<React.ComponentProps<typeof StrategyPicker>, "decisionWaiting">
> = (props) => {
  const { pendingDecision } = useGameContext();
  return <StrategyPicker {...props} decisionWaiting={pendingDecision != null} />;
};

/** Inner sub-component that accesses game context for the substitution button. */
const SubstitutionButton: React.FunctionComponent<{
  managedTeam: 0 | 1;
  teams: string[];
  strategy: Strategy;
  onSubstituted?: () => void;
}> = ({ managedTeam, teams, strategy, onSubstituted }) => {
  const {
    dispatch,
    lineupOrder,
    rosterBench,
    rosterPitchers,
    activePitcherIdx,
    playerOverrides,
    substitutedOut,
    pitcherBattersFaced,
    atBat,
    baseLayout,
    baseRunnerIds,
    teams: gameTeams,
    pendingDecision,
  } = useGameContext();
  const teamId = gameTeams[managedTeam];
  const teamDoc = useTeamWithRoster(teamId);
  const [showPanel, setShowPanel] = React.useState(false);

  // In 3D the pitch on screen is already decided, so a change made now would come too late for
  // the batter the viewer sees. Hold the next pitch, and wait for this one to finish.
  const gate = usePresentationGate();
  const hold = gate?.hold;
  React.useLayoutEffect(() => (showPanel ? hold?.() : undefined), [showPanel, hold]);
  const playOnScreen = gate !== null && !gate.open;

  // Derive pitcher roles from the team doc fetched directly from DB by ID.
  const pitcherRoles = React.useMemo((): Record<string, PitchingRole> => {
    if (!teamDoc) return {};
    const roles: Record<string, PitchingRole> = {};
    for (const p of teamDoc.roster.pitchers) {
      if (p.pitchingRole) roles[p.id] = p.pitchingRole;
    }
    return roles;
  }, [teamDoc]);

  return (
    <>
      <SubButton type="button" onClick={() => setShowPanel((v) => !v)} aria-label="Substitution">
        <Icon name="substitution" /> Substitution
      </SubButton>
      {showPanel && (
        <SubstitutionPanel
          key={managedTeam}
          teamName={teams[managedTeam] ?? "Team"}
          lineupOrder={lineupOrder[managedTeam]}
          rosterBench={rosterBench[managedTeam]}
          rosterPitchers={rosterPitchers[managedTeam]}
          activePitcherIdx={activePitcherIdx[managedTeam]}
          playerOverrides={playerOverrides[managedTeam]}
          substitutedOut={substitutedOut[managedTeam]}
          pitcherRoles={pitcherRoles}
          pitcherBattersFaced={pitcherBattersFaced[managedTeam]}
          runnerIds={
            atBat === managedTeam
              ? (baseRunnerIds ?? []).map((id, base) => (baseLayout[base] ? id : null))
              : []
          }
          waitReason={
            playOnScreen
              ? "You can substitute as soon as this play ends. Skip the play to end it now."
              : null
          }
          onSubstitute={(payload) => {
            reportCommand();
            // Replacing the batter in question here answers it. Other questions stay open.
            if (
              pendingDecision?.kind === "pinch_hitter" &&
              pendingDecision.teamIdx === managedTeam &&
              payload.kind === "batter" &&
              payload.lineupIdx === pendingDecision.lineupIdx
            )
              decisionEnded("answered");
            dispatch({
              type: "make_substitution",
              payload: { teamIdx: managedTeam, strategy, ...payload },
            });
            setShowPanel(false);
            onSubstituted?.();
          }}
          onClose={() => setShowPanel(false)}
        />
      )}
    </>
  );
};

const ManagerModeControls: React.FunctionComponent<Props> = ({
  managerMode,
  strategy,
  managedTeam,
  teams,
  notifPermission,
  gameStarted = false,
  gameOver = false,
  onManagerModeChange,
  onStrategyChange,
  onManagedTeamChange,
  onRequestNotifPermission,
  onSubstituted,
  teamLocked = false,
}) => (
  <>
    <ToggleLabel>
      <input
        type="checkbox"
        checked={managerMode}
        onChange={onManagerModeChange}
        data-testid="manager-mode-toggle"
      />
      Manager Mode
    </ToggleLabel>
    {managerMode && (
      <>
        {teamLocked ? (
          <ToggleLabel>
            Team
            <span data-testid="managed-team-name">{teams[managedTeam]}</span>
          </ToggleLabel>
        ) : (
          <ToggleLabel>
            Team
            <Select value={managedTeam} onChange={onManagedTeamChange}>
              <option value={0}>{teams[0]}</option>
              <option value={1}>{teams[1]}</option>
            </Select>
          </ToggleLabel>
        )}
        <GameStrategyPicker strategy={strategy} onChange={onStrategyChange} />
        {gameStarted && !gameOver && (
          <SubstitutionButton
            managedTeam={managedTeam}
            teams={teams}
            strategy={strategy}
            onSubstituted={onSubstituted}
          />
        )}
        {notifPermission === "granted" && (
          <NotifBadge $ok={true} data-testid="notif-permission-badge">
            <Icon name="bell" /> <SrOnly>Notifications</SrOnly> on
          </NotifBadge>
        )}
        {notifPermission === "denied" && (
          <NotifBadge
            $ok={false}
            title="Enable notifications in your browser settings"
            data-testid="notif-permission-badge"
          >
            <Icon name="bell-off" /> <SrOnly>Notifications</SrOnly> blocked
          </NotifBadge>
        )}
        {notifPermission === "default" && (
          <NotifBadge
            $ok={false}
            onClick={onRequestNotifPermission}
            title="Click to grant notification permission"
            data-testid="notif-permission-badge"
          >
            <Icon name="bell" /> <SrOnly>Notifications</SrOnly> click to enable
          </NotifBadge>
        )}
      </>
    )}
  </>
);

export default ManagerModeControls;
