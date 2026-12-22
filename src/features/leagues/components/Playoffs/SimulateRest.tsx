import * as React from "react";

import { playAhead } from "@feat/league/storage/leagueStore";
import { mayReplayLeftGames } from "@feat/leagues/utils/leftGames";
import Icon from "@shared/components/Icon";
import { appLog } from "@shared/utils/logger";

import { ActionButton, Problem, Rest } from "./styles";

type Props = {
  seasonId: string;
  onBusy: (isBusy: boolean) => void;
};

/** Plays every game that is left, for a player whose own team has none. */
const SimulateRest: React.FunctionComponent<Props> = ({ seasonId, onBusy }) => {
  const [isSimulating, setIsSimulating] = React.useState(false);
  const [problem, setProblem] = React.useState<string | null>(null);
  const runRef = React.useRef<AbortController | null>(null);

  // Nobody could stop it from another page, so leaving this one does.
  React.useEffect(() => () => runRef.current?.abort(), []);

  const simulate = async () => {
    if (runRef.current) return;
    if (!window.confirm("Simulate every game that is left, up to the title?")) return;
    const run = new AbortController();
    runRef.current = run;
    setIsSimulating(true);
    onBusy(true);
    setProblem(null);
    try {
      const rest = { seasonId, withPlayoffs: true };
      if (await mayReplayLeftGames({ ...rest, userSeasonTeamId: null })) {
        await playAhead({ ...rest, signal: run.signal });
      }
    } catch (err: unknown) {
      appLog.error("[SimulateRest] could not play on:", err);
      setProblem(err instanceof Error ? err.message : "Unable to simulate games. Try again.");
    } finally {
      runRef.current = null;
      setIsSimulating(false);
      onBusy(false);
    }
  };

  return (
    <Rest>
      <ActionButton
        type="button"
        $primary={false}
        onClick={() => void simulate()}
        aria-disabled={isSimulating}
        aria-busy={isSimulating}
        data-testid="simulate-rest-button"
      >
        {!isSimulating && <Icon name="skip" />}{" "}
        {isSimulating ? "Simulating the games that are left…" : "Simulate all the games left"}
      </ActionButton>
      {problem && <Problem role="alert">{problem}</Problem>}
    </Rest>
  );
};

export default SimulateRest;
