import * as React from "react";

import { manageTeam } from "@feat/league/storage/leagueStore";
import { FieldSelect, GameActionBtn } from "@feat/leagues/components/styles";
import { seasonTeamName } from "@feat/leagues/utils/seasonTeam";
import { problemText } from "@feat/space/problemText";
import TeamLogo from "@feat/teamLogos/components/TeamLogo";
import type { TeamWithLogo } from "@feat/teamLogos/logoTeam";
import { appLog } from "@shared/utils/logger";

import type { SeasonRecord, SeasonTeamRecord } from "@storage/types";

import { ManagedTeamForm, ManagedTeamHint, ManagedTeamLine, SimulateError } from "./styles";

interface Props {
  season: Pick<SeasonRecord, "id" | "status">;
  seasonTeams: SeasonTeamRecord[];
  userSeasonTeamId: string | null;
  /** By season team id. */
  logos: ReadonlyMap<string, TeamWithLogo>;
  /** While games are being simulated. */
  disabled: boolean;
}

/** Says which team the player manages, or lets them pick one in a season they only watch. */
const ManagedTeam: React.FunctionComponent<Props> = ({
  season,
  seasonTeams,
  userSeasonTeamId,
  logos,
  disabled,
}) => {
  const [picked, setPicked] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [problem, setProblem] = React.useState<string | null>(null);
  const selectId = React.useId();

  const managed = seasonTeams.find(({ id }) => id === userSeasonTeamId);

  // The pressed button is gone once the team is picked, so keyboard users go on from its name.
  const lineRef = React.useRef<HTMLParagraphElement>(null);
  const justPickedRef = React.useRef(false);
  React.useEffect(() => {
    if (!managed || !justPickedRef.current) return;
    justPickedRef.current = false;
    lineRef.current?.focus({ preventScroll: true });
  }, [managed]);

  if (managed) {
    return (
      <ManagedTeamLine ref={lineRef} tabIndex={-1} data-testid="managed-team">
        <TeamLogo team={logos.get(managed.id)} size={32} gap />
        Your team: <strong>{seasonTeamName(managed)}</strong>
      </ManagedTeamLine>
    );
  }
  if (season.status !== "active") return null;

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!picked || saving) return;
    setSaving(true);
    setProblem(null);
    justPickedRef.current = true;
    try {
      await manageTeam(season.id, picked);
    } catch (err) {
      justPickedRef.current = false;
      appLog.error("[ManagedTeam] could not pick a team:", err);
      setProblem(problemText(err, "Something went wrong. Please try again."));
    } finally {
      setSaving(false);
    }
  };

  const teams = seasonTeams
    .map((team) => ({ id: team.id, name: seasonTeamName(team) }))
    .sort((a, b) => a.name.localeCompare(b.name));

  return (
    <ManagedTeamForm onSubmit={(event) => void save(event)} data-testid="pick-team-form">
      <ManagedTeamHint as="label" htmlFor={selectId}>
        You are just watching. Want to manage a team for the rest of the season?
      </ManagedTeamHint>
      <FieldSelect
        id={selectId}
        value={picked}
        onChange={(event) => setPicked(event.target.value)}
        disabled={disabled || saving}
        data-testid="pick-team-select"
      >
        <option value="">Choose a team</option>
        {teams.map(({ id, name }) => (
          <option key={id} value={id}>
            {name}
          </option>
        ))}
      </FieldSelect>
      <GameActionBtn
        type="submit"
        $variant="primary"
        disabled={disabled || saving || !picked}
        data-testid="pick-team-button"
      >
        Manage this team
      </GameActionBtn>
      {problem !== null && <SimulateError>{problem}</SimulateError>}
    </ManagedTeamForm>
  );
};

export default ManagedTeam;
