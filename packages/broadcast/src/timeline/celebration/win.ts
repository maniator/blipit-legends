import type { DefensivePosition, GroundPoint, Vec3 } from "@blipit/scene3d/field/geometry";
import { DEFENSIVE_POSITIONS, distance, yawToward } from "@blipit/scene3d/field/geometry";
import type { PitchEvent, StealEvent } from "@feat/gameplay/context/playEvents";

import type { ActorDraft } from "../actorDraft";
import { offsetBy } from "../route";
import type { ScriptDraft } from "../scriptDraft";
import type { Stage } from "../stage";
import { handOn } from "./greeting";
import { doneWithBall, sulk } from "./losers";
import { callOut, goIn, quirks, runOut, sideOf } from "./teammates";

/** Two files pass right shoulder to right shoulder. */
const FILE = { speed: 1.05, gap: 1.3, apart: 0.84 };
/** Seconds for an arm to come up to a slap and drop again. */
const ARM = 0.3;
const BENCH = 7;

/**
 * Pitcher and catcher meet in front of the mound, on the side the others don't come past, and
 * shake hands. Returns when it is over.
 */
const batteryMeets = (draft: ScriptDraft, from: number, side: 1 | -1): number => {
  const [pitcher, catcher] = [draft.get("P"), draft.get("C")];
  const free = Math.max(from, Math.min(pitcher.arrival, from + 1.5));
  pitcher.play("celebrate", free);
  const up = Math.max(from + 0.5, Math.min(catcher.arrival, from + 1.5));
  const start = pitcher.where(free).at;
  const at: GroundPoint = [start[0] * 0.5 - side * 2, Math.max(-16.6, start[1] + 1.6)];
  const there: GroundPoint = [at[0] + 0.1, at[1] + 0.95];
  const arrives = up + distance(catcher.where(up).at, there) / 3.6 + 0.6;
  catcher.go({ t0: up, t1: arrives, via: [there], yaw: yawToward(there, at) });
  const leaves = Math.max(free + 1.4, arrives - 1.5);
  const meets = leaves + Math.max(1.4, distance(pitcher.where(leaves).at, at) / 3.6 + 0.6);
  pitcher.go({ t0: leaves, t1: meets, via: [at], yaw: yawToward(at, there) });
  const touch = Math.max(arrives, meets) + 0.75;
  const ends = [pitcher, catcher].map((actor) =>
    actor.sync({ motion: "handshake", marker: "touch", at: touch }),
  );
  const place = { at, yaw: yawToward(at, there) };
  const palm = pitcher.markerPoint("handshake", "touch", place);
  for (const actor of [pitcher, catcher])
    for (const later of [0, 0.4, 0.8])
      actor.reach(
        handOn(actor, "right"),
        touch + later,
        [palm[0], palm[1] + (later === 0.4 ? 0.05 : 0), palm[2]],
        0.42,
      );
  return Math.max(...ends) - 0.4;
};

interface File {
  from: GroundPoint;
  heading: number;
  /** Metres from the head of the file to the way's beginning at time zero of the file. */
  begins: number;
}

/** Where the `n`th in a file is at a time: at a place that waits until it sets off. */
const placeIn = ({ from, heading, begins }: File, n: number, t: number): GroundPoint =>
  offsetBy(from, heading, 0, Math.max(0, t - begins) * FILE.speed - n * FILE.gap);

/** Catches up with a moving place in the file. Returns when. */
const fallIn = (
  actor: ActorDraft,
  file: File,
  n: number,
  { t0, pace }: { t0: number; pace: number },
) => {
  const here = actor.where(t0).at;
  let t = t0 + 0.4;
  while (t < t0 + 40 && distance(here, placeIn(file, n, t)) / pace + 0.6 > t - t0) t += 0.1;
  const to = placeIn(file, n, t);
  const moving = t > file.begins;
  actor.go({ t0, t1: t, via: [to], yaw: moving ? undefined : file.heading, carry: moving });
  return t;
};

/** Walks on with the file for a while, one hand out for whoever comes the other way. */
const march = (
  actor: ActorDraft,
  file: File,
  n: number,
  { joined, until }: { joined: number; until: number },
): void => {
  const t0 = Math.max(joined, file.begins);
  if (until - t0 < 0.3) return;
  actor.go({
    t0,
    t1: until,
    via: [placeIn(file, n, until)],
    from: FILE.speed,
    carry: true,
    gait: "walk_greet",
  });
};

/**
 * The end of a win in the field: a fist from the pitcher, a handshake with his catcher, then the
 * fielders walk in past the teammates who came out to meet them, a slap for everyone. Returns the
 * moment the two files meet and the moment they are through.
 */
export const winningLine = (
  draft: ScriptDraft,
  event: PitchEvent | StealEvent,
  stage: Stage | null,
): { shaken: number; meet: number; through: number } => {
  const team = (1 - event.battingTeam) as 0 | 1;
  const side = sideOf(team);
  const vary = quirks(event, "win");
  const from = draft.revealAt + 0.3;
  const shaken = batteryMeets(draft, from, side);

  const head: GroundPoint = [side * 5, -11.5];
  const door: GroundPoint = [side * 13, -4.8];
  const heading = yawToward(head, door);
  const fielders: File = { from: head, heading, begins: Math.max(shaken + 1.2, from + 6.5) };
  const length = distance(head, door);
  const across = offsetBy(door, heading, -FILE.apart, 0);
  const bench: File = { from: across, heading: heading + Math.PI, begins: fielders.begins - 1.2 };

  // Nearest first: the outfielders run in and join the end of the file on the move.
  const order = [...DEFENSIVE_POSITIONS].sort(
    (a, b) => rank(draft, a, head) - rank(draft, b, head),
  );
  const mates = callOut(draft, event, { team, stage, count: BENCH });
  /** When the `i`th fielder and the `j`th from the bench are side by side. */
  const meets = (i: number, j: number): number =>
    (length + FILE.speed * (fielders.begins + bench.begins) + (i + j) * FILE.gap) /
    (2 * FILE.speed);

  const inFile = order.map((position, i) => {
    const actor = draft.get(position);
    const t0 =
      position === "P" || position === "C"
        ? shaken + (position === "P" ? 0 : 0.3)
        : Math.max(
            from + vary.range(0.1, 0.9),
            Math.min(actor.arrival, from + 1.5),
            doneWithBall(draft, position),
          );
    const far = distance(actor.where(t0).at, head) > 30;
    return { actor, joined: fallIn(actor, fielders, i, { t0, pace: far ? 5.8 : 2.6 }) };
  });
  const cameOut = mates.map((actor, j) => {
    const to = placeIn(bench, j, bench.begins);
    const t = Math.max(from + 0.4, bench.begins - 5.5 + j * 0.35);
    const joined = runOut(actor, { t, to, yaw: bench.heading, pace: 2.9 });
    return { actor, joined };
  });

  const last = meets(order.length - 1, mates.length - 1) + 0.6;
  inFile.forEach(({ actor, joined }, i) => {
    const done = meets(i, mates.length - 1) + 0.5;
    march(actor, fielders, i, { joined, until: done });
    goIn(actor, Math.max(done, joined), 1.35);
  });
  cameOut.forEach(({ actor, joined }, j) => {
    const settled = Math.max(joined, bench.begins);
    const done = Math.max(settled + 0.5, meets(order.length - 1, j) + 0.5);
    march(actor, bench, j, { joined: settled, until: done });
    // Round the outside and back in behind the others.
    const here = actor.where(done).at;
    const back = offsetBy(here, bench.heading, 1.7, 0.4);
    actor.go({ t0: done, t1: done + 1.9, via: [offsetBy(here, bench.heading, 0.8, 0.9), back] });
    goIn(actor, done + 1.9, 1.4);
  });

  inFile.forEach(({ actor: fielder, joined }, i) =>
    cameOut.forEach(({ actor: mate, joined: ready }, j) => {
      const t = meets(i, j);
      if (t < Math.max(joined, fielders.begins, ready) + ARM + 0.15) return;
      const [a, b] = [fielder.where(t).at, mate.where(t).at];
      const height = 1.18 + 0.22 * vary.next();
      const point: Vec3 = [(a[0] + b[0]) / 2, height, (a[1] + b[1]) / 2];
      fielder.reach(handOn(fielder, "right"), t, point, ARM, "handshake");
      mate.reach(handOn(mate, "right"), t, point, ARM, "handshake");
    }),
  );
  sulk(draft, { team: event.battingTeam, from: draft.revealAt + 0.5, vary });
  return { shaken, meet: meets(0, 0), through: last };
};

const rank = (draft: ScriptDraft, position: DefensivePosition, head: GroundPoint): number => {
  if (position === "P") return -2;
  if (position === "C") return -1;
  return distance(draft.get(position).where(draft.revealAt + 0.5).at, head);
};
