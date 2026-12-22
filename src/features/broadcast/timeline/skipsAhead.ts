import { distance } from "@feat/broadcast/field/geometry";
import { coachSpot } from "@feat/broadcast/field/geometry";

import { isBelow } from "./dugoutWay";
import { sampleRoot } from "./sampling";
import type { Stage, StagePlayer } from "./stage";
import type { ActorTrack, PlayScript } from "./types";

/** Metres from where somebody was that a viewer notices. */
const NOTICED = 0.8;

const nameOf = ({ team, playerId, role }: Pick<ActorTrack, "team" | "playerId" | "role">): string =>
  `${team}:${playerId ?? role}`;

/**
 * Whether anybody in sight is not where the last play left them: picked up farther along, on the
 * field already, or gone from it. Somebody who never looks away would see them jump.
 */
export const skipsAhead = (stage: Stage | null, { actors }: PlayScript): boolean => {
  if (!stage) return true;
  const team = stage.coaches;
  const coaches =
    team === undefined
      ? []
      : (["first", "third"] as const).map((base) => ({
          team,
          playerId: null,
          role: `coach_${base}` as const,
          at: coachSpot(base),
        }));
  const crew = (stage.umpires ?? []).map(({ role, at }) => ({
    team: null,
    playerId: role,
    role,
    at,
  }));
  const before = new Map(
    [...stage.players, ...coaches, ...crew].map((one) => [nameOf(one), one] as const),
  );
  const unseen = ({
    team: side,
    at,
  }: {
    team: StagePlayer["team"] | null;
    at: StagePlayer["at"];
  }) => side !== null && isBelow(at, side);
  const there = new Set<string>();
  for (const track of actors) {
    if (track.visible[0] > 0 || track.visible[1] <= 0) continue;
    const { at } = sampleRoot(track, 0);
    const name = nameOf(track);
    there.add(name);
    const was = before.get(name);
    if (
      was
        ? distance(was.at, at) > NOTICED && !(unseen(was) && unseen({ ...track, at }))
        : !unseen({ ...track, at })
    )
      return true;
  }
  return [...before].some(([name, was]) => !there.has(name) && !unseen(was));
};
