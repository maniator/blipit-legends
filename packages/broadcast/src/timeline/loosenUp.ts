import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { distance, yawToward } from "@blipit/scene3d/field/geometry";
import { getMotionInfo } from "@blipit/scene3d/motion";
import type { Cosmetic } from "@blipit/scene3d/timeline/cosmetic";
import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";
import type { ActorRole } from "@blipit/scene3d/timeline/types";
import type { State } from "@feat/gameplay/context/index";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { resolveBatterPlayerId } from "@feat/gameplay/context/resolveBatterPlayerId";

import type { ActorDraft } from "./actorDraft";
import { addUmpires } from "./assemble";
import { fillBench } from "./bench";
import type { PitchingPlans } from "./bullpen";
import { fillPens } from "./bullpen";
import { defenseOf } from "./cast";
import { wayIn } from "./dugoutWay";
import { keepApart } from "./keepApart";
import type { SavedPlayerLooks } from "./physique";
import type { PlayScript } from "./playScript";
import { routeLength } from "./route";
import { ScriptDraft } from "./scriptDraft";
import { fieldingHand } from "./stage";

/**
 * Before the game: each team loosens up on its own side of the outfield. Some play catch, some
 * stretch and some run. Then the visitors head in, while the home side stays out and takes its
 * positions from there. It is a script of its own, so whatever comes next picks everyone up where
 * they are.
 */

export interface LoosenOptions {
  /** How long it takes: from about 9 s. The visitors are on the way in when it ends. */
  seconds: number;
  /** Somebody in the stands can look anywhere at any time. */
  fromStands?: boolean;
  /** Who may relieve whom, for the bullpens. */
  plans?: PitchingPlans;
  /** How the players look, where that is saved. */
  saved?: SavedPlayerLooks;
}

/** Metres out along the foul line, and metres from it into the outfield. */
type Place = readonly [along: number, inward: number];

const spotFor = (team: 0 | 1, [along, inward]: Place): GroundPoint => {
  const side = team === 1 ? 1 : -1;
  return [side * Math.SQRT1_2 * (along - inward), -Math.SQRT1_2 * (along + inward)];
};

/**
 * Partners throw in from the line and back, one pair beside the other. A little toward center, so
 * that a camera by the dugout sees both ends of a throw.
 */
const PAIRS: readonly (readonly [Place, Place])[] = [
  [
    [43, 2],
    [52.5, 19],
  ],
  [
    [48.5, 2.6],
    [58.2, 20.4],
  ],
];
/** Between the first two, so that a phone held upright shows a whole throw as well. */
const MIDDLE_OF_THROWS: Place = [49, 11];
/** Standing about in a loose group. */
const STRETCHERS: readonly Place[] = [
  [58, 4.6],
  [57.2, 7.8],
  [60.2, 6.6],
];
/** Side by side from the line toward center, and back at a walk. */
const RUNNERS: readonly Place[] = [
  [66, 3],
  [68.2, 3.6],
];
const RUN = 24;
const RUN_SPEED = 5.6;
const RUN_TIME = RUN / RUN_SPEED + 0.8;
const WALK = 1.6;
const JOG_IN = 3.7;
/** Seconds to turn round before that. */
const TURNS = 1;

/** Metres a second of an easy throw, and seconds from a catch to the next release. */
const TOSS = 19;
const CATCH_TO_THROW = 1.7;
/** Earliest first throw, and how much later the second pair starts: one ball is always moving. */
const FIRST_THROW = 1.7;
const SECOND_PAIR = 1.5;
/** Seconds from a catch until somebody is free to go. */
const CAUGHT = 1.7;
/** Seconds between two people going through the same door. */
const IN_TURN = 0.6;

/** Seconds before the end at which the visitors start in, less in a short one. */
const HEADS_IN = 5.2;
const HEADS_IN_SHARE = 0.35;
/** Share of that in which they all set off, one after the other. */
const SETTING_OFF = 0.65;
/** Nobody is in the middle of a throw when it ends. */
const DONE_BY = 0.3;

/** Recordings of `idle_stretch` by style: arms, shaking the arms out, shaking a leg out. */
const STRETCHES = [0, 1 / 16, 2 / 16] as const;

/** Seconds a picture needs at least, and the longest wide one. */
const SHORTEST_LOOK = 2.9;
const WIDE_LOOK = 3.2;
/** The visitors' picture starts once the first of them has turned right round and is moving. */
const MOVING = 1.6;

type Sight = "wide" | "run" | "catch" | "stretch" | "heading_in";

interface Plan {
  headsIn: number;
  looks: { t: number; sight: Sight }[];
}

/** What there is time to look at, and when. */
const planFor = (seconds: number): Plan => {
  const headsIn = seconds - Math.min(HEADS_IN, seconds * HEADS_IN_SHARE);
  const showsIn = seconds - headsIn - MOVING >= SHORTEST_LOOK;
  const until = showsIn ? headsIn + MOVING : seconds;
  const count = Math.min(4, Math.max(1, Math.floor(until / SHORTEST_LOOK)));
  const first = count > 1 ? Math.min(WIDE_LOOK, until / count) : until;
  const each = count > 1 ? (until - first) / (count - 1) : 0;
  const sights: Sight[] = ["run", "catch", "stretch"];
  if (first + RUN_TIME + 1 > seconds - DONE_BY) sights.shift();
  const looks = sights.slice(0, count - 1).map((sight, i) => ({ t: first + i * each, sight }));
  return {
    headsIn,
    looks: [
      { t: 0, sight: "wide" },
      ...looks,
      ...(showsIn ? [{ t: until, sight: "heading_in" as const }] : []),
    ],
  };
};

const DEFENSE = ["LF", "CF", "RF", "1B", "2B", "3B", "SS"] as const;

interface Player {
  role: ActorRole;
  playerId: string | null;
}

/** The side that takes the field first, by position, and the hitters of the other one. */
const squad = (state: State, team: 0 | 1): Player[] => {
  const defense = defenseOf(state, team);
  if (team !== state.atBat)
    return DEFENSE.map((position) => ({ role: position, playerId: defense[position] }));
  return Array.from({ length: 9 }, (_, i) => ({
    role: `exit_${i}` as const,
    playerId: resolveBatterPlayerId(state, team, i),
  }));
};

/** Two people play catch until `until`. The one who ends up with the ball takes it along. */
const playCatch = (
  draft: ScriptDraft,
  [a, b]: readonly [ActorDraft, ActorDraft],
  { from: first, until, vary }: { from: number; until: number; vary: Cosmetic },
) => {
  const ball = draft.spareBall();
  let [from, to] = [a.track.role, b.track.role];
  ball.hold(0, from, "glove");
  let release = first + vary.range(0, 0.5);
  const seconds = distance(a.where(0).at, b.where(0).at) / TOSS;
  let done = 0;
  while (release + seconds + CAUGHT < until) {
    const arrive = release + seconds;
    const motions = { throwMotion: "warmup_throw", catchMotion: "field_catch_chest" } as const;
    draft.throwTo({ from, to, release, arrive, ...motions, ball, gain: 0.3 });
    done = arrive + 0.8;
    [from, to] = [to, from];
    release = arrive + CATCH_TO_THROW + vary.range(0, 0.7);
  }
  return { ball, holder: from, done };
};

/** Seconds into the arms' recording before there is much to see. */
const ARMS_UP = 3.4;
const lengthOf = (style: number): number => getMotionInfo("idle_stretch", { style }).duration;

/**
 * One stretch after another, never the same twice running. At `seenAt` it is the arms if there
 * is time for that, and otherwise the next one that fits.
 */
const stretch = (
  actor: ActorDraft,
  { until, seenAt, vary }: { until: number; seenAt: number | null; vary: Cosmetic },
): void => {
  const loosen = (from: number, to: number, first: number): void => {
    let [t, last] = [from, first - 1];
    for (;;) {
      const next = STRETCHES.map((_, k) => last + 1 + k).find(
        (i) => t + lengthOf(STRETCHES[i % STRETCHES.length]) <= to && i - last < STRETCHES.length,
      );
      if (next === undefined) return;
      const style = STRETCHES[next % STRETCHES.length];
      actor.act("idle_stretch", t, { style, until: to, then: "stand" });
      t += lengthOf(style) + vary.range(0.3, 1);
      last = next;
    }
  };
  if (seenAt === null) return loosen(vary.range(0, 1.2), until, Math.floor(vary.range(1, 4)));
  // The arms come up as the picture gets there. The others are short, and show from the start.
  const shortest = Math.min(...STRETCHES.map(lengthOf)) + 0.05;
  const armsFit = seenAt - ARMS_UP + lengthOf(STRETCHES[0]) <= until;
  const start = Math.max(0, armsFit ? seenAt - ARMS_UP : Math.min(seenAt - 0.6, until - shortest));
  loosen(vary.range(0, 0.6), start, 1);
  loosen(start, until, STRETCHES.length);
};

/** One run out, and as much of the walk back as there is time for. */
const runOut = (
  actor: ActorDraft,
  { team, place, start, until }: { team: 0 | 1; place: Place; start: number; until: number },
): void => {
  const [along, inward] = place;
  const arrive = start + RUN_TIME;
  if (arrive > until) return;
  const far = spotFor(team, [along, inward + RUN]);
  actor.go({ t0: start, t1: arrive, via: [far], gait: "run" });
  const back = Math.min(RUN, Math.max(0, until - arrive - 1) * WALK);
  if (back < 3) return;
  const t0 = arrive + 0.6;
  actor.go({ t0, t1: t0 + back / WALK, via: [spotFor(team, [along + 1.4, inward + RUN - back])] });
};

export const buildLoosening = (
  event: PlayEvent,
  { seconds, fromStands = false, plans, saved }: LoosenOptions,
): PlayScript => {
  const state = event.before;
  const vary = cosmeticFor(`loosen:${state.gameInstanceId ?? state.teams.join()}`);
  const draft = new ScriptDraft(state, saved);
  const { headsIn, looks } = planFor(seconds);
  const timeOf = (sight: Sight): number | null =>
    looks.find((look) => look.sight === sight)?.t ?? null;
  /** The runners set off as the picture gets to them. */
  const runs = timeOf("run") ?? SHORTEST_LOOK;
  const stretches = timeOf("stretch");
  const subjects: Partial<Record<Sight, ActorRole>> = {};

  for (const team of [0, 1] as const) {
    const people = squad(state, team);
    const goesIn = team === state.atBat;
    const stretching = people.length - PAIRS.length * 2 - RUNNERS.length;
    const places = [...PAIRS.flat(), ...STRETCHERS.slice(0, stretching), ...RUNNERS];
    const firstRunner = places.length - RUNNERS.length;
    const actors = people.map(({ role, playerId }, i) => {
      const at = spotFor(team, places[i]);
      const partner = i < 4 ? places[i % 2 ? i - 1 : i + 1] : null;
      const [along, inward] = places[i];
      const toward: GroundPoint = partner
        ? spotFor(team, partner)
        : i >= firstRunner
          ? spotFor(team, [along, inward + RUN])
          : spotFor(team, [58.5 + vary.range(-0.5, 0.5), 6.3]);
      const hand = fieldingHand(state, team, playerId);
      return draft.add({
        role,
        team,
        playerId,
        at,
        yaw: yawToward(at, toward),
        side: hand,
        throws: hand,
        equipment: { glove: i < 4 || !goesIn ? "field" : "none", head: "cap" },
        idle: "stand",
      });
    });

    const [outside, inside] = wayIn(team, "exit_0");
    const metres = (actor: ActorDraft): number => distance(actor.where(0).at, outside);
    // The nearest first, so that nobody overtakes anybody.
    const inOrder = [...actors].sort((a, b) => metres(a) - metres(b));
    const oneByOne = ((seconds - headsIn) * SETTING_OFF) / Math.max(1, actors.length - 1);
    const leaves = new Map(
      inOrder.map((actor, i) => [actor, goesIn ? headsIn + oneByOne * i : seconds - DONE_BY]),
    );

    const catches = PAIRS.flatMap((_, i) => {
      const [a, b] = [actors[2 * i], actors[2 * i + 1]];
      return a && b
        ? [
            playCatch(draft, [a, b], {
              from: FIRST_THROW + i * SECOND_PAIR,
              until: Math.min(leaves.get(a)!, leaves.get(b)!),
              vary,
            }),
          ]
        : [];
    });
    actors.slice(4, firstRunner).forEach((actor, i) => {
      // The last to leave, or somebody who stays if the picture does not change before that.
      const seen = i === firstRunner - 5 && goesIn === (timeOf("heading_in") !== null);
      const seenAt = seen ? stretches : null;
      if (seenAt !== null) subjects.stretch = actor.track.role;
      stretch(actor, { until: leaves.get(actor)!, seenAt, vary });
    });
    actors.slice(firstRunner).forEach((actor, i) => {
      const place = RUNNERS[i];
      runOut(actor, {
        team,
        place,
        start: runs + i * vary.range(0.15, 0.4),
        until: leaves.get(actor)!,
      });
    });

    if (goesIn) subjects.heading_in = inOrder[0].track.role;
    else subjects.run = actors[firstRunner].track.role;

    let last = 0;
    for (const actor of goesIn ? inOrder : []) {
      const catching = catches.find(({ holder }) => holder === actor.track.role);
      const t0 = Math.max(leaves.get(actor)!, actor.idleFrom, catching?.done ?? 0);
      const way = [actor.where(t0).at, outside, inside];
      const t1 = Math.max(last + IN_TURN, t0 + TURNS + routeLength(way) / JOG_IN);
      last = t1;
      actor.go({ t0, t1, via: [outside, inside] });
      actor.hide(t1);
      catching?.ball.end(t1);
    }
  }
  keepApart(draft.actors.values(), { since: 0, until: seconds });

  draft.quiet.push([0, seconds]);
  const homeSide = state.atBat === 0 ? 1 : 0;
  for (const { t, sight } of looks) {
    const subject = subjects[sight] ?? null;
    if (sight === "wide") draft.shot({ t, kind: "overview", subject });
    else if (sight === "catch")
      draft.shot({ t, kind: "throwing_line", subject, focus: spotFor(homeSide, MIDDLE_OF_THROWS) });
    else if (sight === "stretch") draft.shot({ t, kind: "player_close", subject, size: "full" });
    else draft.shot({ t, kind: sight === "run" ? "outfield_track" : "runner", subject });
  }
  addUmpires(draft, null, seconds);
  fillPens(draft, event, { stage: null, plans, seconds, fromStands });
  fillBench(draft, event, { stage: null, seconds });
  return draft.finish(event, seconds);
};
