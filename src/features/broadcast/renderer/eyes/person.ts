import type { GroundPoint } from "@feat/broadcast/field/geometry";
import { benchSpot } from "@feat/broadcast/field/geometry";
import type { ActorRole, ActorTrack, PlayScript } from "@feat/broadcast/timeline/types";

import type { EyesChoice, EyesRole } from "./roles";

/** Whose eyes the viewer looks through, and where that person is. No rendering. */

/** The person whose eyes the camera has. */
export interface OwnBody {
  track: ActorTrack;
  /** Leaves out all of them, and not just the head. */
  unseen: boolean;
}

const LEAD_RUNNER_FIRST: readonly ActorRole[] = ["runner_3", "runner_2", "runner_1"];

const isThere = ({ visible }: ActorTrack, time: number): boolean =>
  time >= visible[0] && time <= visible[1];

/** The kinds of change in which somebody new takes over a job, and which job. */
const TAKES_OVER: Partial<Record<PlayScript["event"]["kind"], EyesRole>> = {
  pitching_change: "P",
  pinch_hitter: "batter",
  pinch_runner: "runner",
};

/** The person's own track at this moment, or null while they are nowhere to be seen. */
export const personAt = (
  { actors, event, revealAt }: Pick<PlayScript, "actors" | "event" | "revealAt">,
  time: number,
  choice: EyesChoice,
): ActorTrack | null => {
  const there = (test: (track: ActorTrack) => boolean) =>
    actors.find((track) => test(track) && isThere(track, time)) ?? null;
  if (choice.kind === "player")
    return there(({ team, playerId }) => team === choice.team && playerId === choice.id);
  const { role } = choice;
  // One runner for the whole play: a run that scores must not throw the view to somebody else.
  // With nobody on base, the batter is the next one who may run.
  const lead = LEAD_RUNNER_FIRST.find((wanted) => actors.some((one) => one.role === wanted));
  const job = role === "runner" ? (lead ?? "batter") : role;
  const track = there((one) => one.role === job);
  if (time < revealAt || TAKES_OVER[event.kind] !== role) return track;
  // The new one has the job now, and the old one walks off without the viewer.
  const leaving = "outId" in event && (!track || track.playerId === event.outId);
  return (leaving && there((one) => one.role === "relief")) || track;
};

/** The rail of the dugout, for a player the picture has no place for, such as a reliever. */
export const railSpot = (team: 0 | 1): { at: GroundPoint; yaw: number } =>
  benchSpot(team, { seat: -0.6, standing: true });
