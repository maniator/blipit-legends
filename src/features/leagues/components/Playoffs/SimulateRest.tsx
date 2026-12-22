import * as React from "react";

import { playAhead, simulatePlayoffs } from "@feat/league/storage/leagueStore";
import { mayReplayLeftGames } from "@feat/leagues/utils/leftGames";
import { problemText } from "@feat/space/problemText";
import Icon from "@shared/components/Icon";
import { appLog } from "@shared/utils/logger";

import { ActionButton, Problem, Rest } from "./styles";

/** "others" stops at the player's next game, "day" after today's games, and "all" at the title. */
export type SimulateChoice = "others" | "day" | "all";

const LABELS: Record<SimulateChoice, string> = {
  others: "Simulate the others up to your next game",
  day: "Simulate today's games",
  all: "Simulate all the games left",
};

type Props = {
  seasonId: string;
  /** The season team of the player, if they manage one. */
  playersTeamId?: string;
  /** May be empty. This has to stay on the page while it runs, because leaving stops it. */
  choices: SimulateChoice[];
  onBusy: (isBusy: boolean) => void;
};

/** Plays several playoff games with one tap. */
const SimulateRest: React.FunctionComponent<Props> = ({
  seasonId,
  playersTeamId,
  choices,
  onBusy,
}) => {
  const [running, setRunning] = React.useState<SimulateChoice | null>(null);
  const [problem, setProblem] = React.useState<string | null>(null);
  const runRef = React.useRef<AbortController | null>(null);

  // Nobody could stop it from another page, so leaving this one does.
  React.useEffect(() => () => runRef.current?.abort(), []);

  const simulate = async (choice: SimulateChoice) => {
    if (runRef.current) return;
    if (choice === "all" && !window.confirm("Simulate every game that is left, up to the title?")) {
      return;
    }
    const run = new AbortController();
    runRef.current = run;
    setRunning(choice);
    onBusy(true);
    setProblem(null);
    const seasonTeamId = choice === "others" ? playersTeamId : undefined;
    try {
      const { signal } = run;
      const mayStart = await mayReplayLeftGames({
        seasonId,
        userSeasonTeamId: seasonTeamId ?? null,
        withPlayoffs: true,
      });
      if (!mayStart) return;
      if (choice === "all") await playAhead({ seasonId, withPlayoffs: true, signal });
      else await simulatePlayoffs({ seasonId, seasonTeamId, oneDay: choice === "day", signal });
    } catch (err: unknown) {
      appLog.error("[SimulateRest] could not play on:", err);
      setProblem(problemText(err, "Unable to simulate games. Try again."));
    } finally {
      runRef.current = null;
      setRunning(null);
      onBusy(false);
    }
  };

  // What was pressed stays, also when its last games no longer call for it.
  const shown = running && !choices.includes(running) ? [running, ...choices] : choices;
  if (shown.length === 0 && !problem) return null;

  return (
    <Rest>
      {shown.map((choice) => (
        <ActionButton
          key={choice}
          type="button"
          $primary={false}
          onClick={() => void simulate(choice)}
          aria-disabled={running !== null}
          aria-busy={running === choice}
          data-testid={`simulate-${choice === "all" ? "rest" : choice}-button`}
        >
          {running !== choice && <Icon name="skip" />}{" "}
          {running === choice ? "Simulating…" : LABELS[choice]}
        </ActionButton>
      ))}
      {problem && <Problem role="alert">{problem}</Problem>}
    </Rest>
  );
};

export default SimulateRest;
