import type { DefensivePosition, GroundPoint } from "@feat/broadcast/field/geometry";
import { distance, yawToward } from "@feat/broadcast/field/geometry";
import { getMotionInfo } from "@feat/broadcast/motion";
import type { State } from "@feat/gameplay/context/index";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { resolveBatterPlayerId } from "@feat/gameplay/context/resolveBatterPlayerId";

import type { ActorDraft } from "./actorDraft";
import { fillBench } from "./bench";
import { defenseOf, throwingHand } from "./cast";
import type { Cosmetic } from "./cosmetic";
import { cosmeticFor } from "./cosmetic";
import { wayIn } from "./dugoutWay";
import { keepApart } from "./keepApart";
import { routeLength } from "./route";
import { ScriptDraft } from "./scriptDraft";
import type { ActorRole, Pacing, PlayScript } from "./types";

/**
 * Before the game: each team loosens up on its own side of the outfield. Some play catch, some
 * stretch and some run, and then they all go in. It is a script of its own, so whatever comes
 * next picks everyone up where they are.
 */

export interface LoosenOptions {
  /** How long it may take. Whoever is not in the dugout by then is still on the way. */
  seconds: number;
  pacing: Exclude<Pacing, "instant">;
  /** Somebody in the stands can look anywhere at any time. */
  fromStands?: boolean;
}

/** Metres out along the foul line, and metres from it into the outfield. */
type Place = readonly [along: number, inward: number];

const spotFor = (team: 0 | 1, [along, inward]: Place): GroundPoint => {
  const side = team === 1 ? 1 : -1;
  return [side * Math.SQRT1_2 * (along - inward), -Math.SQRT1_2 * (along + inward)];
};

/** Partners throw in from the line and back, one pair beside the other. */
const PAIRS: readonly (readonly [Place, Place])[] = [
  [
    [36, 2],
    [37, 21],
  ],
  [
    [42, 2.6],
    [43, 24],
  ],
];
/** Standing about in a loose group. */
const STRETCHERS: readonly Place[] = [
  [49, 5],
  [51.4, 7.2],
  [48.4, 8.4],
];
/** Side by side from the line toward center, and back at a walk. */
const RUNNERS: readonly Place[] = [
  [56, 3],
  [58.2, 3.6],
];
const RUN = 24;
const RUN_SPEED = 5.6;
const WALK = 1.6;
const JOG_IN = 3.7;

/** Metres a second of an easy throw, and seconds from a catch to the next release. */
const TOSS = 19;
const CATCH_TO_THROW = 2.1;
/** Seconds before a throw at which whoever has the ball stands ready. */
const FIRST_THROW = 1.7;
/** Seconds between two people going through the same door. */
const IN_TURN = 0.6;

/** The last one is in this long before it ends. */
const IN_BY = 0.4;
/** At least this share is spent loosening up, however far they have to go. */
const SHARE = { realistic: 0.2, brisk: 0.7, fast: 1 } as const;

const DEFENSE = ["LF", "CF", "RF", "1B", "2B", "3B", "SS"] as const;

/** The side that takes the field first, by position, and the hitters of the other one. */
const squad = (state: State, team: 0 | 1): { role: ActorRole; playerId: string | null }[] => {
  if (team === state.atBat)
    return Array.from({ length: 9 }, (_, i) => ({
      role: `mate_${i}` as const,
      playerId: resolveBatterPlayerId(state, team, i),
    }));
  const defense = defenseOf(state, team);
  return DEFENSE.map((role) => ({ role, playerId: defense[role] }));
};

/** Two people play catch until `until`. The one who ends up with the ball takes it along. */
const playCatch = (
  draft: ScriptDraft,
  [a, b]: readonly [ActorDraft, ActorDraft],
  { until, vary }: { until: number; vary: Cosmetic },
) => {
  const ball = draft.spareBall();
  let [from, to] = [a.track.role, b.track.role];
  ball.hold(0, from, "glove");
  let release = FIRST_THROW + vary.range(0, 1.6);
  const seconds = distance(a.where(0).at, b.where(0).at) / TOSS;
  let done = 0;
  while (release + seconds + 1 < until) {
    const arrive = release + seconds;
    const motions = { throwMotion: "warmup_throw", catchMotion: "field_catch_chest" } as const;
    draft.throwTo({ from, to, release, arrive, ...motions, ball, gain: 0.3 });
    done = arrive + 0.8;
    [from, to] = [to, from];
    release = arrive + CATCH_TO_THROW + vary.range(0, 0.7);
  }
  return { ball, holder: from, done };
};

const stretch = (actor: ActorDraft, { until, vary }: { until: number; vary: Cosmetic }): void => {
  const length = getMotionInfo("idle_stretch").duration;
  for (let t = vary.range(0, 1.8); t + length < until; t += length + vary.range(0.6, 2.4))
    actor.play("idle_stretch", t);
};

/** One run out, and as much of the walk back as there is time for. */
const runOut = (
  actor: ActorDraft,
  { team, place, start, until }: { team: 0 | 1; place: Place; start: number; until: number },
): void => {
  const [along, inward] = place;
  const arrive = start + RUN / RUN_SPEED + 0.8;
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
  { seconds, pacing, fromStands = false }: LoosenOptions,
): PlayScript => {
  const state = event.before;
  const vary = cosmeticFor(`loosen:${state.gameInstanceId ?? state.teams.join()}`);
  const draft = new ScriptDraft(state);

  for (const team of [0, 1] as const) {
    const people = squad(state, team);
    const stretching = people.length - PAIRS.length * 2 - RUNNERS.length;
    const places = [...PAIRS.flat(), ...STRETCHERS.slice(0, stretching), ...RUNNERS];
    const firstRunner = places.length - RUNNERS.length;
    const actors = people.map(({ role, playerId }, i) => {
      const at = spotFor(team, places[i]);
      const partner = i < 4 ? places[i % 2 ? i - 1 : i + 1] : null;
      const runs = i >= firstRunner;
      const [along, inward] = places[i];
      const toward: GroundPoint = partner
        ? spotFor(team, partner)
        : runs
          ? spotFor(team, [along, inward + RUN])
          : spotFor(team, [49.6 + vary.range(-0.5, 0.5), 6.9]);
      const hand = throwingHand(playerId, i < 4 ? (role as DefensivePosition) : "LF");
      return draft.add({
        role,
        team,
        playerId,
        at,
        yaw: yawToward(at, toward),
        side: hand,
        throws: hand,
        equipment: { glove: i < 4 ? "field" : "none", head: "cap" },
        idle: "stand",
      });
    });

    // In through the outfield door, one after the other and the nearest first. Whoever has far to go
    // stops sooner, and when time is short they are still on the way when the picture changes.
    const [outside, inside] = wayIn(team, "exit_0");
    const metres = ({ track: { role } }: ActorDraft): number => {
      const i = people.findIndex((one) => one.role === role);
      const [along, inward] = places[i];
      const from = spotFor(team, [along, inward + (i < firstRunner ? 0 : RUN)]);
      return routeLength([from, outside, inside]);
    };
    const inOrder = [...actors].sort((a, b) => metres(a) - metres(b));
    const leaves = new Map(
      inOrder.map((actor, i) => {
        const arrives = seconds - IN_BY - IN_TURN * (inOrder.length - 1 - i);
        const t = Math.max(arrives - metres(actor) / JOG_IN, seconds * SHARE[pacing]);
        return [actor, t] as const;
      }),
    );

    const catches = PAIRS.flatMap((_, i) => {
      const [a, b] = [actors[2 * i], actors[2 * i + 1]];
      return a && b
        ? [playCatch(draft, [a, b], { until: Math.min(leaves.get(a)!, leaves.get(b)!), vary })]
        : [];
    });
    actors
      .slice(4, firstRunner)
      .forEach((actor) => stretch(actor, { until: leaves.get(actor)!, vary }));
    actors.slice(firstRunner).forEach((actor, i) => {
      const place = RUNNERS[i];
      runOut(actor, {
        team,
        place,
        start: 0.6 + i * vary.range(0.1, 0.35),
        until: leaves.get(actor)!,
      });
    });

    let last = 0;
    for (const actor of inOrder) {
      const catching = catches.find(({ holder }) => holder === actor.track.role);
      const t0 = Math.max(leaves.get(actor)!, actor.idleFrom, catching?.done ?? 0);
      const way = [actor.where(t0).at, outside, inside];
      const t1 = Math.max(last + IN_TURN, t0 + routeLength(way) / JOG_IN);
      last = t1;
      actor.go({ t0, t1, via: [outside, inside] });
      actor.hide(t1);
      catching?.ball.end(t1);
    }
  }
  keepApart(draft.actors.values(), { since: 0, until: seconds });

  draft.quiet.push([0, seconds]);
  // Wide first, then one of each: a throw, a stretch, and the other side at it too.
  const looks = [
    { kind: "overview", subject: null },
    { kind: "outfield_track", subject: "LF" },
    { kind: "player_close", subject: "2B" },
    { kind: "outfield_track", subject: "mate_0" },
    { kind: "wide", subject: null },
  ] as const;
  const shown = Math.max(1, Math.min(looks.length, Math.floor(seconds / 3.5)));
  looks.slice(0, shown).forEach((look, i) => draft.shot({ t: (seconds * i) / shown, ...look }));
  if (fromStands) fillBench(draft, event, { stage: null, throughout: seconds });
  return draft.finish(event, seconds);
};
