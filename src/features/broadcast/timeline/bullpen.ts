import type { PenSpot } from "@blipit/scene3d/field/bullpen";
import { gateSteps, PEN, penPoint, penSpotAt, penYaw } from "@blipit/scene3d/field/bullpen";
import type { GroundPoint, Vec3 } from "@blipit/scene3d/field/geometry";
import { bullpenSpot, distance } from "@blipit/scene3d/field/geometry";
import { groundHeight } from "@blipit/scene3d/field/ground";
import { getMotionInfo } from "@blipit/scene3d/motion";
import { BEHIND_RAIL } from "@blipit/scene3d/motion/clips/railSpot";
import type { MotionName } from "@blipit/scene3d/motion/types";
import { BULLPEN } from "@blipit/scene3d/renderer/ballpark/layout";
import { flight } from "@blipit/scene3d/timeline/ballistics";
import type { Cosmetic } from "@blipit/scene3d/timeline/cosmetic";
import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";
import { sampleRoot, toLocal } from "@blipit/scene3d/timeline/sampling";
import type { ActorRole, Shot, ShotKind } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import {
  derivePitchCountThresholds,
  isPitcherEligibleForChange,
  likelyReliever,
} from "@feat/gameplay/context/aiPitchingDecision";
import type { State } from "@feat/gameplay/context/index";
import type { PlayEvent, SubstitutionEvent } from "@feat/gameplay/context/playEvents";

import type { ActorDraft, Placement } from "./actorDraft";
import type { BallDraft } from "./ballDraft";
import { pitchingHand } from "./cast";
import { keepApart } from "./keepApart";
import { routeLength } from "./route";
import type { ScriptDraft } from "./scriptDraft";
import type { Stage } from "./stage";

/**
 * Life in the bullpens: relievers wait on the bench and at the rail, and whoever the manager is
 * likely to call gets up and throws. The game alone decides who comes in and when. What is shown
 * here follows from its state, so whoever comes in has been warming up whenever that could be seen
 * coming.
 */

/** What managers know about their pitchers that a game's state doesn't say. */
export interface PitchingPlans {
  /** Starters, relievers or both, by player, as set in the team editor. */
  roles: readonly [Record<string, string>, Record<string, string>];
  /** How early the computer changes pitchers, 0 to 100. */
  aggressiveness: number;
}
const NO_PLANS: PitchingPlans = { roles: [{}, {}], aggressiveness: 50 };

type Rest = "sit_bench" | "rail_lean";
type PenRole = Extract<ActorRole, `pen_${number}`>;

/** Along the pen, metres: places for relievers and then for the two bullpen catchers. */
const PLACES: readonly { along: number; rest: Rest }[] = [
  { along: 0.7, rest: "sit_bench" },
  { along: -3.1, rest: "rail_lean" },
  { along: 3.6, rest: "sit_bench" },
  { along: 1.9, rest: "rail_lean" },
  { along: -2.6, rest: "sit_bench" },
  { along: -1.5, rest: "sit_bench" },
];
const RELIEVERS = 4;
/** Fewer relievers than this would leave the bullpen looking deserted. */
const COMPANY = 3;
const LOOSE = 0.12;
/** Along the pen, a pitcher farther than this is on the mound. */
const LANE_FROM = 5;
/** Along the pen, there is nobody beyond this. */
const PEN_ENDS = 14;
const LANE_WIDTH = PEN.lanes[1] - PEN.lanes[0];
/** Metres in front of the middle of the bench that somebody sitting on it has their feet. */
const SEATED = 0.3;

const roleFor = (team: 0 | 1, place: number): PenRole => `pen_${team * PLACES.length + place}`;

/** Bullpen catchers are on the staff, like coaches, and not among the players. */
export const isPenCatcher = (role: ActorRole): boolean =>
  role.startsWith("pen_") && Number(role.slice(4)) % PLACES.length >= RELIEVERS;

interface Post extends Placement {
  spot: PenSpot;
  idle: MotionName;
}

const placeOf = (team: 0 | 1, place: number): Post => {
  const { along, rest } = PLACES[place];
  const spot: PenSpot = {
    along: along + cosmeticFor(`pen:${team}:${place}`).range(-LOOSE, LOOSE),
    out: rest === "sit_bench" ? PEN.bench.out - SEATED : PEN.rail.out + BEHIND_RAIL,
  };
  return { spot, at: penPoint(team, spot), yaw: penYaw(team, "field"), idle: rest };
};

/** Whoever has no place yet comes into the pen by the door behind the bench. */
const byTheDoor = (team: 0 | 1): Placement => ({
  at: penPoint(team, { along: PEN.door, out: BULLPEN.depth - 0.9 }),
  yaw: penYaw(team, "field"),
});

/** Metres behind the plate that a catcher squats, as in the game. */
const BEHIND_PLATE = 1.75;
const rubberOf = (team: 0 | 1, lane: number): Post => {
  const spot = { along: PEN.rubber, out: PEN.lanes[lane] };
  return { spot, at: penPoint(team, spot), yaw: penYaw(team, "plate"), idle: "stand" };
};
const plateOf = (team: 0 | 1, lane: number): Post => {
  const spot = { along: PEN.plate - BEHIND_PLATE, out: PEN.lanes[lane] };
  return { spot, at: penPoint(team, spot), yaw: penYaw(team, "rubber"), idle: "stand" };
};

/* ---------------------------------------------------------------- who is there */

/** Pitches before the earliest change at which somebody gets up: about an inning's worth. */
const AHEAD = 15;

const isRelief = (role: string | undefined): boolean => role !== "SP";

/** Relievers who can still come in, in the order of the roster. */
const available = (state: State, team: 0 | 1, { roles }: PitchingPlans): string[] => {
  const active = state.activePitcherIdx?.[team] ?? 0;
  const gone = state.substitutedOut?.[team] ?? [];
  return (state.rosterPitchers?.[team] ?? []).filter((id, i) =>
    isPitcherEligibleForChange(id, i, active, gone, roles[team][id]),
  );
};

/**
 * Whom the manager may want next, one for each lane. It depends on which side the hitter bats from,
 * so there can be one for the left-handers and one for the others.
 */
const likely = (state: State, team: 0 | 1, { roles }: PitchingPlans): string[] => {
  const batting = (1 - team) as 0 | 1;
  const picks = (state.lineupOrder?.[batting] ?? [null]).map((_, slot) => {
    const batterIndex: [number, number] = [...(state.batterIndex ?? [0, 0])];
    batterIndex[batting] = slot;
    return likelyReliever({ ...state, batterIndex }, team, roles[team]);
  });
  const order = state.rosterPitchers?.[team] ?? [];
  return [...new Set(picks)]
    .filter((id): id is string => id !== null)
    .slice(0, PEN.lanes.length)
    .sort((a, b) => order.indexOf(a) - order.indexOf(b));
};

/** The pitcher in the game is getting tired, so somebody should be ready. */
const isTiring = (state: State, team: 0 | 1, { aggressiveness }: PitchingPlans): boolean =>
  (state.pitcherPitchCount?.[team] ?? 0) >=
  derivePitchCountThresholds(aggressiveness).mediumCount - AHEAD;

/** Who throws in which lane. */
const warmingUp = (state: State, team: 0 | 1, plans: PitchingPlans): string[] =>
  isTiring(state, team, plans) ? likely(state, team, plans) : [];

type Seats = (string | null | undefined)[];

interface Seating {
  plans: PitchingPlans;
  stage: Stage | null;
  /** On the field or in the dugout during this play. */
  gone: ReadonlySet<string | null>;
}

/**
 * Who has which place: a name, nobody in particular (`null`), or an empty seat (`undefined`).
 * Whoever had one in the last play keeps it. After that only somebody who has to warm up joins them,
 * by the door.
 */
const seatRelievers = (state: State, team: 0 | 1, { plans, stage, gone }: Seating): Seats => {
  const before = Array.from(
    { length: RELIEVERS },
    (_, place) => stage?.players.find(({ role }) => role === roleFor(team, place))?.playerId,
  );
  const free = available(state, team, plans).filter((id) => !gone.has(id));
  const wanted = likely(state, team, plans).filter((id) => free.includes(id));
  const seats: Seats = before.map((id) => (id && free.includes(id) ? id : undefined));
  const joining = isManned(stage, team) ? wanted : [...wanted, ...free];
  for (const id of new Set(joining)) {
    const empty = seats.findIndex((taken, i) => taken === undefined && before[i] === undefined);
    if (!seats.includes(id) && empty >= 0) seats[empty] = id;
  }
  // Counted from the whole staff, so that nobody turns up when somebody else is called in.
  const { roles } = plans;
  const staff = (state.rosterPitchers?.[team] ?? []).slice(1);
  const nameless = COMPANY - staff.filter((id) => isRelief(roles[team][id])).length;
  for (let place = RELIEVERS - 1, left = nameless; place >= 0 && left > 0; place--)
    if (seats[place] === undefined && !before[place]) {
      seats[place] = null;
      left -= 1;
    }
  return seats;
};

/** Somebody could be seen in this pen as the last play ended. */
const isManned = (stage: Stage | null, team: 0 | 1): boolean =>
  stage?.players.some((player) => player.team === team && player.role.startsWith("pen_")) ?? false;

/** Everybody of a team who is in the picture somewhere else. */
const elsewhere = (draft: ScriptDraft, team: 0 | 1): Set<string | null> =>
  new Set(
    [...draft.actors.values()]
      .filter(({ track }) => track.team === team)
      .map(({ track }) => track.playerId),
  );

/** Who throws in which lane. Whoever is in one already stays there. */
const lanesOf = (
  ids: readonly string[],
  team: 0 | 1,
  stage: Stage | null,
): (string | undefined)[] => {
  const lanes: (string | undefined)[] = PEN.lanes.map((out) =>
    ids.find((id) => {
      const was = stage?.players.find((p) => p.team === team && p.playerId === id);
      const spot = was && penSpotAt(team, was.at);
      return spot && spot.along > LANE_FROM && Math.abs(spot.out - out) < LANE_WIDTH / 2;
    }),
  );
  for (const id of ids) {
    const empty = lanes.indexOf(undefined);
    if (!lanes.includes(id) && empty >= 0) lanes[empty] = id;
  }
  return lanes;
};

/* ---------------------------------------------------------------- getting about */

const WALK = 1.6;
/** Farther than this from where they belong, metres, somebody walks there. */
const OFF = 0.35;
/** Along the pen: behind the mounds, and behind the catchers. */
const BEHIND = { mound: 11.5, catcher: -12.1 } as const;
/** Along the pen, people farther from its middle than this are at one end of a lane. */
const LANE_ENDS = 8.6;
/**
 * Where people walk past the bench and past the rail: clear of knees in the middle of the pen, and
 * nearer to its sides at the ends, clear of whoever is pitching or catching.
 */
interface Passage {
  middle: number;
  ends: number;
}
const PASSAGES: { bench: Passage; rail: Passage } = {
  bench: { middle: 6.25, ends: 6.9 },
  rail: { middle: 2, ends: 1.3 },
};
/** Along the pen, from the one to the other. */
const [MIDDLE, ENDS] = [4.5, 6.5];
const passageOf = ({ out }: PenSpot): Passage => (out > 3.9 ? PASSAGES.bench : PASSAGES.rail);

/** Down a passage from somewhere in the middle of the pen to one end of it. */
const toEnd = ({ along }: PenSpot, end: number, { middle, ends }: Passage): PenSpot[] => {
  const way = Math.sign(end);
  return [
    { along: way * MIDDLE, out: middle },
    { along: way * ENDS, out: ends },
    { along: end, out: ends },
  ].filter((turn) => turn.along * way > along * way);
};

/** From one place in the pen to another without crossing a lane. Starts after `from`. */
const walkway = (from: PenSpot, to: PenSpot): PenSpot[] => {
  const atEnd = (spot: PenSpot) => Math.abs(spot.along) > LANE_ENDS;
  const endOf = (spot: PenSpot) => (spot.along > 0 ? BEHIND.mound : BEHIND.catcher);
  const side = passageOf(atEnd(from) && !atEnd(to) ? to : from);
  const leave = { along: from.along, out: side.middle };
  const turns: PenSpot[] = [];
  if (atEnd(from)) turns.push({ along: endOf(from), out: from.out });
  else turns.push(leave);
  if (atEnd(to)) {
    if (atEnd(from)) turns.push({ along: endOf(from), out: side.ends });
    else turns.push(...toEnd(from, endOf(to), side));
    turns.push({ along: endOf(to), out: side.ends }, { along: endOf(to), out: to.out });
  } else {
    const other = passageOf(to);
    // From the bench to the rail and back they go round behind the mounds.
    const end = atEnd(from) ? endOf(from) : BEHIND.mound;
    if (!atEnd(from) && side !== other) turns.push(...toEnd(from, end, side));
    if (atEnd(from) || side !== other) turns.push(...toEnd(to, end, other).reverse());
    turns.push({ along: to.along, out: other.middle });
  }
  // Somebody picked up in the middle of a walk may be past a turn, or right at it.
  return [...turns, to].filter(
    (spot, i, all) => gap(spot, i ? all[i - 1] : from) > 0.25 || i === all.length - 1,
  );
};

const gap = (a: PenSpot, b: PenSpot): number => Math.hypot(a.along - b.along, a.out - b.out);

/** From a place in the pen through the gate and a step onto the field. */
export const wayFromPen = (team: 0 | 1, from: GroundPoint): GroundPoint[] => {
  const { inside, outside } = gateSteps(team);
  const spot = penSpotAt(team, from);
  const side = passageOf(spot);
  const way =
    spot.along > LANE_ENDS
      ? [{ along: BEHIND.mound, out: spot.out }]
      : [{ along: spot.along, out: side.middle }, ...toEnd(spot, BEHIND.mound, side)];
  return [...way.map((at) => penPoint(team, at)), inside, outside];
};

/**
 * Where they are as a play begins, and walks them to where they belong. Returns when they are there.
 * Somebody getting up does so at `start`, and anybody already on their feet after `wait`.
 */
const takePost = (
  draft: ScriptDraft,
  person: { role: PenRole; team: 0 | 1; playerId: string | null; side: "L" | "R" },
  {
    post,
    seat,
    was,
    start,
    wait,
  }: { post: Post; seat: Post; was?: Placement; start: number; wait: number },
): { actor: ActorDraft; there: number } => {
  const from = was ?? post;
  const resting = distance(from.at, seat.at) < OFF;
  const catcher = isPenCatcher(person.role);
  const actor = draft.add({
    ...person,
    throws: person.side,
    at: from.at,
    yaw: from.yaw,
    // The same from the bench to the mound, so that nobody has to be drawn twice.
    equipment: { glove: catcher ? "mitt" : "field", head: "cap" },
    idle: resting ? seat.idle : "stand",
  });
  const metres = distance(from.at, post.at);
  if (metres < OFF) {
    if (was && post.idle === "stand") actor.face(0, post.yaw);
    return { actor, there: 0 };
  }
  // A step back to the rubber needs no detour.
  const via =
    metres < 2.2
      ? [post.at]
      : walkway(penSpotAt(person.team, from.at), post.spot).map((at) => penPoint(person.team, at));
  const t0 = resting ? start : wait;
  const t1 = t0 + routeLength([from.at, ...via]) / WALK + 0.6;
  actor.go({ t0, t1, via, yaw: post.yaw, then: post.idle });
  return { actor, there: t1 + 0.8 };
};

/* ---------------------------------------------------------------- throwing */

/** Seconds, as in the warm-ups on the field: easier and slower than any pitch in the game. */
const PITCH_SECONDS = 0.6;
const LOB = 1;
/** The catcher gets up, and lets the pitcher walk back to the rubber and turn before the throw. */
const RETURN_AFTER = 3.4;
const BREATH = 1.1;
const SET = 0.6;
/** Seconds after each release or catch until whoever made it stands easy. */
const FOLLOWS = 1.9;
const CAUGHT = 0.9;
/** The mitt from the feet of a catcher, metres in front and above the ground. */
const MITT = { ahead: 0.6, low: 0.5, high: 0.95 };
const POP = 0.4;
/** Seconds before the release that a catcher's hands come apart in `field_throw`. */
const HANDS_PART = 0.41;

interface Session {
  team: 0 | 1;
  lane: number;
  pitcher: ActorRole;
  catcher: ActorRole;
  ball: BallDraft;
  /** Who has the ball at first. */
  holder: "pitcher" | "catcher";
  from: number;
  /** Everything is over by then. */
  until: number;
  vary: Cosmetic;
  /** Somebody is close enough to hear it. */
  audible: boolean;
}

const backTo = (actor: ActorDraft, { at, yaw }: Post, t: number): void => {
  const from = Math.max(t, actor.idleFrom);
  const metres = distance(actor.where(from).at, at);
  if (metres < OFF) actor.face(from, yaw);
  else actor.go({ t0: from, t1: from + metres / WALK + 0.6, via: [at], yaw });
};

const pitchTo = (draft: ScriptDraft, session: Session, release: number): number => {
  const { team, lane, ball, vary } = session;
  const pitcher = draft.get(session.pitcher);
  const catcher = draft.get(session.catcher);
  const motion = "pitch_stretch";
  const start = release - pitchLead();
  pitcher.loop("pitch_set", start - SET);
  catcher.loop("catcher_crouch", Math.max(catcher.idleFrom, catcher.arrival, start - 0.6));
  pitcher.sync({ motion, marker: "release", at: release, then: "stand" });
  const caught = release + PITCH_SECONDS;
  const [x, z] = penPoint(team, {
    along: PEN.plate - BEHIND_PLATE + MITT.ahead,
    out: PEN.lanes[lane] + vary.range(-0.2, 0.2),
  });
  const mitt: Vec3 = [x, groundHeight(x, z) + vary.range(MITT.low, MITT.high), z];
  ball.hold(start - SET, session.pitcher, "throwing");
  ball.fly(flight(release, caught, pitcher.hand("throwing", release), mitt));
  const { root } = catcher.frame(caught);
  catcher.sync({
    motion: "catcher_receive",
    marker: "catch",
    at: caught,
    then: "catcher_crouch",
    target: toLocal(root, catcher.scale, mitt),
  });
  catcher.reach("glove", caught, mitt, 0.22);
  ball.hold(caught, session.catcher, "glove");
  if (session.audible) draft.sound(caught, "glove_pop", mitt, POP);
  backTo(pitcher, rubberOf(team, lane), release + 0.95);
  return caught;
};
const pitchLead = (): number => getMotionInfo("pitch_stretch").markers.release ?? 1;

/** Pitches and throws back for as long as there is time for the next one. */
const throwAway = (draft: ScriptDraft, session: Session): void => {
  const { team, lane, ball, from, until, vary, pitcher, catcher } = session;
  let { holder } = session;
  ball.hold(0, session[holder], "glove");
  let t = from + (holder === "pitcher" ? 0 : 1.4);
  for (;;) {
    if (holder === "pitcher") {
      const release = t + SET + pitchLead();
      if (release + FOLLOWS > until) return;
      t = pitchTo(draft, session, release) + RETURN_AFTER;
      holder = "catcher";
    } else {
      const arrive = t + LOB;
      if (arrive + CAUGHT > until) return;
      // Known beforehand, because looking for that moment is the slowest part of planning a throw.
      ball.hold(t - HANDS_PART, catcher, "throwing");
      draft.throwTo({
        from: catcher,
        to: pitcher,
        release: t,
        arrive,
        ball,
        gain: session.audible ? POP / 2 : 0,
        catchMotion: "field_catch_chest",
      });
      backTo(draft.get(catcher), plateOf(team, lane), t + 0.7);
      t = arrive + BREATH + vary.range(0, 1.6);
      holder = "pitcher";
    }
  }
};

const heldBy = (stage: Stage | null, role: ActorRole): boolean =>
  stage?.players.some((player) => player.role === role && player.hasBall) ?? false;

/* ---------------------------------------------------------------- what the cameras see */

const isRight = (toward: string): boolean => toward.startsWith("right");
const FOLLOWING: ReadonlySet<ShotKind> = new Set(["outfield_track", "outfield_high"]);

/** While a picture may show the pen of this team, seconds, or null when none does. */
const onScreen = (draft: ScriptDraft, team: 0 | 1): readonly [number, number] | null => {
  const shots = [...draft.shots].sort((a, b) => a.t - b.t);
  const toward = draft.hit?.toward;
  const shows = ({ kind, focus }: Shot): boolean => {
    if (kind === "bullpen") return (focus?.[0] ?? 0) > 0 === (team === 1);
    if (!FOLLOWING.has(kind) || !toward || toward === "center") return false;
    return isRight(toward) === (team === 1);
  };
  const seen = shots.map((shot, i) => ({ shot, until: shots[i + 1]?.t ?? Infinity }));
  const times = seen.filter(({ shot }) => shows(shot));
  return times.length ? [times[0].shot.t, times[times.length - 1].until] : null;
};

/** Pictures during a wait that can make room for one of the bullpen. */
const LOOKS: ReadonlySet<ShotKind> = new Set([
  "dugout",
  "crowd",
  "scoreboard",
  "skyline",
  "player_close",
]);
/** Shorter than this, a picture ends before the throw does. */
const LONG_ENOUGH = 3;
const LOOK_IN = 0.3;

/** Now and then the broadcast looks in on whoever is warming up, instead of somewhere else. */
const lookIn = (draft: ScriptDraft, team: 0 | 1, vary: Cosmetic): void => {
  const shots = [...draft.shots].sort((a, b) => a.t - b.t);
  const pitching = shots.findIndex(({ kind }) => kind === "center_field");
  const looks = shots.filter(
    ({ t, kind }, i) => i < pitching && LOOKS.has(kind) && shots[i + 1].t - t >= LONG_ENOUGH,
  );
  if (!looks.length || !vary.chance(LOOK_IN)) return;
  const i = draft.shots.indexOf(vary.pick(looks));
  draft.shots[i] = penShot(team, draft.shots[i].t, null);
};

export const penShot = (team: 0 | 1, t: number, subject: ActorRole | null): Shot => ({
  t,
  kind: "bullpen",
  subject,
  focus: bullpenSpot(team),
});

/* ---------------------------------------------------------------- the whole pen */

/** Seconds between the call and the first of them getting up. */
const GETS_UP = 0.8;
const NEXT_UP = 0.9;
const STEP = 0.25;

const isInPen = (team: 0 | 1, at: GroundPoint): boolean => {
  const { along, out } = penSpotAt(team, at);
  return out > 0 && out < BULLPEN.depth && Math.abs(along) < PEN_ENDS;
};

/** The others stay where they are until whoever is called in is out of the gate. */
const seesOff = (draft: ScriptDraft, team: 0 | 1, seconds: number): number => {
  const relief = draft.actors.get("relief");
  let t = 0;
  while (relief && t < seconds && isInPen(team, relief.where(t).at)) t += STEP;
  return t;
};

const fillOne = (
  draft: ScriptDraft,
  event: PlayEvent,
  {
    team,
    stage,
    plans,
    window: [from, until],
    seconds,
    audible,
  }: {
    team: 0 | 1;
    stage: Stage | null;
    plans: PitchingPlans;
    window: readonly [number, number];
    seconds: number;
    audible: boolean;
  },
): void => {
  const called = event.kind === "pitching_change" && event.team === team;
  // The phone has rung: from now on everybody knows who is next.
  const state = called ? event.after : event.before;
  const gone = elsewhere(draft, team);
  if (called) gone.delete(event.inId);
  // As they sat before the call, so that nobody is on the place that the new pitcher gets up from.
  const seats = seatRelievers(event.before, team, { plans, stage, gone }).map((id) =>
    called && id === event.inId ? undefined : id,
  );
  const throwing = warmingUp(state, team, plans).filter((id) => seats.includes(id));
  const up = lanesOf(throwing, team, stage);
  const manned = isManned(stage, team);
  const wait = called ? seesOff(draft, team, seconds) : 0;
  const vary = cosmeticFor(`pen:${team}:${event.seq}`);
  const scored = event.kind === "pitch" && event.runs > 0 && event.battingTeam === team;
  const cheers =
    scored ||
    ("endsGame" in event &&
      event.endsGame &&
      event.after.score[team] > event.after.score[1 - team]);

  const ready = new Map<ActorRole, number>();
  const settle = (
    place: number,
    { playerId, side, post }: { playerId: string | null; side: "L" | "R"; post: Post | null },
  ): void => {
    const role = roleFor(team, place);
    const seat = placeOf(team, place);
    const was =
      stage?.players.find((player) => player.role === role && player.playerId === playerId) ??
      (manned ? byTheDoor(team) : undefined);
    const { actor, there } = takePost(
      draft,
      { role, team, playerId, side },
      {
        post: post ?? seat,
        seat,
        was,
        start: wait + GETS_UP + NEXT_UP * (place % RELIEVERS),
        wait,
      },
    );
    ready.set(role, there);
    actor.track.visible = [from, until];
    if (!post && cheers && there === 0)
      actor.play("celebrate", draft.revealAt + 0.3 + 0.2 * place, seat.idle);
  };
  seats.forEach((playerId, place) => {
    if (playerId === undefined) return;
    const lane = playerId === null ? -1 : up.indexOf(playerId);
    const side = pitchingHand(state, team, playerId);
    settle(place, { playerId, side, post: lane < 0 ? null : rubberOf(team, lane) });
  });
  const lanes = PEN.lanes.map((_, lane) => lane);
  for (const lane of lanes)
    settle(RELIEVERS + lane, {
      playerId: null,
      side: "R",
      post: up[lane] ? plateOf(team, lane) : null,
    });

  up.forEach((playerId, lane) => {
    if (playerId === undefined) return;
    const pitcher = roleFor(team, seats.indexOf(playerId));
    const catcher = roleFor(team, RELIEVERS + lane);
    const both = Math.max(ready.get(pitcher)!, ready.get(catcher)!);
    throwAway(draft, {
      team,
      lane,
      pitcher,
      catcher,
      ball: draft.spareBall(),
      holder: heldBy(stage, catcher) ? "catcher" : "pitcher",
      // Never both at once.
      from: Math.max(both, from) + 0.3 + lane * 2.3 + vary.range(0, 0.8),
      until: seconds,
      vary,
      audible,
    });
  });
  const people = [...draft.actors.values()].filter(
    ({ track }) => track.team === team && isInPen(team, track.path[0].at),
  );
  // Whoever is called in has to hit the gate, so the others step round them.
  keepApart(people, { until: seconds, movable: (role) => role.startsWith("pen_") });
};

export interface PenOptions {
  stage: Stage | null;
  plans?: PitchingPlans;
  /** How long the play lasts. */
  seconds: number;
  /** Somebody in the stands can look over at any time. */
  fromStands: boolean;
}

/** Puts everybody in the bullpens whom somebody may see during this play. */
export const fillPens = (
  draft: ScriptDraft,
  event: PlayEvent,
  { stage, plans = NO_PLANS, seconds, fromStands }: PenOptions,
): void => {
  const fielding = (1 - event.before.atBat) as 0 | 1;
  if (!fromStands && event.kind === "pitch" && warmingUp(event.before, fielding, plans).length)
    lookIn(draft, fielding, cosmeticFor(`look:${event.seq}:${event.before.pitchKey ?? 0}`));
  for (const team of [0, 1] as const) {
    const called = event.kind === "pitching_change" && event.team === team;
    const window = fromStands || called ? ([0, Infinity] as const) : onScreen(draft, team);
    if (window) fillOne(draft, event, { team, stage, plans, window, seconds, audible: fromStands });
  }
};

/** Where the pitcher who is called in is at that moment, and what they are doing. */
export const calledFrom = (
  draft: ScriptDraft,
  event: SubstitutionEvent,
  { stage, plans = NO_PLANS }: Pick<PenOptions, "stage" | "plans">,
): Placement & { idle: MotionName; warm: boolean } => {
  const { before, team, inId } = event;
  const gone = elsewhere(draft, team);
  const place = seatRelievers(before, team, { plans, stage, gone }).indexOf(inId);
  const lane = lanesOf(warmingUp(before, team, plans), team, stage).indexOf(inId);
  const was = stage?.players.find(
    (p) => p.team === team && p.playerId === inId && p.role.startsWith("pen_"),
  );
  // Somebody the bullpen has no seat for, such as a starter who helps out, comes from inside.
  const seat = place < 0 ? null : placeOf(team, place);
  const { at, yaw } = was ?? (lane >= 0 ? rubberOf(team, lane) : (seat ?? byTheDoor(team)));
  const resting = seat !== null && distance(at, seat.at) < OFF;
  return { at, yaw, idle: resting ? seat.idle : "stand", warm: lane >= 0 };
};

/** Metres from the gate at which it begins to open for somebody, and at which it is open. */
const OPENS = { from: 5, wide: 2 } as const;

/** How far a pen's gate is open for whoever comes through: 0 is shut, 1 is wide open. */
export const gateOpen = (
  { actors, event }: Pick<PlayScript, "actors" | "event">,
  team: 0 | 1,
  t: number,
): number => {
  const track =
    event.kind === "pitching_change" && event.team === team
      ? actors.find(({ role }) => role === "relief")
      : undefined;
  if (!track) return 0;
  const { inside, outside } = gateSteps(team);
  const gate: GroundPoint = [(inside[0] + outside[0]) / 2, (inside[1] + outside[1]) / 2];
  const metres = distance(sampleRoot(track, t).at, gate);
  const k = Math.min(1, Math.max(0, (OPENS.from - metres) / (OPENS.from - OPENS.wide)));
  return k * k * (3 - 2 * k);
};
