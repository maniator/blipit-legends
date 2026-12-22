import type { GroundPoint } from "@feat/broadcast/field/geometry";
import { benchSpot } from "@feat/broadcast/field/geometry";
import type { ActorRole, ActorTrack, PlayScript } from "@feat/broadcast/timeline/types";

import type { EyesChoice } from "./roles";

/** Whose eyes the viewer looks through, and where that person is. No rendering. */

const LEAD_RUNNER_FIRST: readonly ActorRole[] = ["runner_3", "runner_2", "runner_1"];

const isThere = ({ visible }: ActorTrack, time: number): boolean =>
  time >= visible[0] && time <= visible[1];

/** The person's own track at this moment, or null while they are nowhere to be seen. */
export const personAt = (
  { actors }: Pick<PlayScript, "actors">,
  time: number,
  choice: EyesChoice,
): ActorTrack | null => {
  const there = (test: (track: ActorTrack) => boolean) =>
    actors.find((track) => test(track) && isThere(track, time)) ?? null;
  if (choice.kind === "player")
    return there(({ team, playerId }) => team === choice.team && playerId === choice.id);
  const { role } = choice;
  if (role !== "runner") return there((track) => track.role === role);
  // With nobody on base, the batter is the next one who may run.
  for (const wanted of LEAD_RUNNER_FIRST) {
    const runner = there((track) => track.role === wanted);
    if (runner) return runner;
  }
  return there((track) => track.role === "batter");
};

/** The rail of the dugout, for a player the picture has no place for, such as a reliever. */
export const railSpot = (team: 0 | 1): { at: GroundPoint; yaw: number } =>
  benchSpot(team, { seat: -0.6, standing: true });
