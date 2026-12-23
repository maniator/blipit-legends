import type { DefensivePosition, GroundPoint, Vec3 } from "@blipit/scene3d/field/geometry";
import {
  batterSpot,
  DEFENSIVE_POSITIONS,
  distance,
  HOME,
  yawToward,
} from "@blipit/scene3d/field/geometry";
import { getMotionInfo } from "@blipit/scene3d/motion";
import { throwTime } from "@blipit/scene3d/timeline/ballistics";
import type { Cosmetic } from "@blipit/scene3d/timeline/cosmetic";
import type { StealEvent } from "@feat/gameplay/context/playEvents";

import { headIn, isSlide, runBases, settleOnBag, slidesWith, slideVariety } from "./baserunning";
import { callAtBag, showCall } from "./calls";
import type { Bag } from "./fielding";
import { bagSpot } from "./fielding";
import type { Delivery } from "./pitchSequence";
import { receivePitch } from "./pitchSequence";
import type { ScriptDraft } from "./scriptDraft";

/** Seconds from a runner's first step to the bag, slide included. */
const STEAL_TIME = 3.7;

/** Who took the throw, when the engine recorded it. */
const takesThrow = (draft: ScriptDraft, { recorded }: StealEvent): DefensivePosition | null => {
  const step = recorded?.steps.find(({ type }) => type === "fielded");
  if (step?.type !== "fielded") return null;
  return DEFENSIVE_POSITIONS.find((role) => draft.get(role).track.playerId === step.by) ?? null;
};

/**
 * Break, delivery, receipt, throw, slide, tag, call. The simulator resolves a steal between
 * pitches, so the pitch thrown here is part of the picture only: no count changes and no
 * ball or strike is called.
 */
export const playSteal = (
  draft: ScriptDraft,
  event: StealEvent,
  { delivery, vary }: { delivery: Delivery; vary: Cosmetic },
): number => {
  const move = event.moves.find((m) => m.to !== m.from)!;
  const from = move.from as 0 | 1;
  const bag = (from + 1) as Bag;
  const role = `runner_${(from + 1) as 1 | 2}` as const;
  const runner = draft.get(role);

  receivePitch(draft, delivery);
  // The first step comes as the pitcher's front foot leaves the ground.
  const breakAt = delivery.release - vary.range(0.78, 0.92);
  // The booth sees the runner go when everybody does.
  draft.cue({ t: breakAt + 0.1, kind: "booth", beat: "contact" });
  const off = runner.play("runner_break", breakAt, "run");

  const anyone = bag === 1 ? (vary.chance(0.6) ? "SS" : "2B") : "3B";
  const cover = takesThrow(draft, event) ?? anyone;
  const fielder = draft.get(cover);
  const receive = getMotionInfo("catcher_receive");
  const throwAt =
    delivery.caught +
    Math.min(0.3, receive.duration - (receive.markers.catch ?? 0)) +
    (getMotionInfo("catcher_throw").markers.release ?? 0.7) * 0.7;
  const metres = distance(draft.get("C").where(delivery.caught).at, bagSpot(bag));
  const ball = throwAt + throwTime(metres, 35);
  const natural = breakAt + STEAL_TIME * (bag === 2 ? 0.96 : 1);
  // Catch and tag are one movement, so the ball is always there first.
  const tag = getMotionInfo("field_tag").markers;
  const sweep = (tag.touch ?? 0.6) - (tag.catch ?? 0.35);
  const early = sweep + vary.range(0, 0.1);
  const arrive = event.success ? natural : Math.max(natural, ball + early);
  const ballAt = event.success ? Math.max(ball, arrive + vary.range(0, 0.2)) : arrive - early;
  const tagAt = ballAt + sweep;

  runBases(draft, role, {
    from,
    to: bag,
    start: off,
    arrive,
    finish: "slide",
    speed: 7,
    slide: { against: "steal", vary: slideVariety(event, from) },
  });
  // The tag goes on whatever the runner reaches for the bag with, just before it.
  const slide = runner.track.segments.map(({ motion }) => motion).find(isSlide)!;
  const shin = runner.frame(tagAt);
  const foot = shin.pose[slidesWith(slide, runner.side)];
  const c = Math.cos(shin.root.yaw);
  const s = Math.sin(shin.root.yaw);
  const leg: Vec3 = [
    shin.root.at[0] + (foot[0] * c + foot[2] * s) * shin.scale,
    Math.max(0.2, foot[1] + 0.12),
    shin.root.at[1] + (foot[2] * c - foot[0] * s) * shin.scale,
  ];
  // Astride the bag, where the runner's foot comes in under the glove.
  const spot = fielder.spotFor("field_tag", "touch", leg, yawToward(bagSpot(bag), HOME));
  fielder.go({
    t0: breakAt + 0.3,
    t1: ballAt - 0.7,
    via: [spot],
    yaw: yawToward(spot, HOME),
    then: "field_ready",
  });
  // Seen by the catcher, who faces the field, a left-handed batter stands on the right.
  const batterOnRight = draft.get("batter").where(delivery.caught).at[0] * batterSpot("L")[0] > 0;
  draft.throwTo({
    from: "C",
    to: cover,
    release: ballAt - throwTime(metres, 35),
    arrive: ballAt,
    throwMotion: "catcher_throw",
    catchMotion: "field_tag",
    clear: batterOnRight === (draft.get("C").track.throws === "R"),
  });
  fielder.reach("glove", tagAt, leg, 0.35);

  const calledAt = tagAt + 0.55;
  callAtBag(draft, bag, {
    t: calledAt,
    call: event.success ? "safe" : "out",
    from: breakAt + 0.3,
  });
  // The tag is over: give the runner the bag back.
  const [x, z] = spot;
  const [bx, bz] = bagSpot(bag);
  const apart = distance(spot, [bx, bz]) || 1;
  const clear: GroundPoint = [x + ((x - bx) / apart) * 1.6, z + ((z - bz) / apart) * 1.6];
  fielder.go({
    t0: calledAt + 0.35,
    t1: calledAt + 1.6,
    via: [clear],
    yaw: yawToward(clear, HOME),
  });
  if (event.success) settleOnBag(draft, role, bag, arrive + 2.2);
  else headIn(draft, role, { t: arrive + 2.4, team: event.battingTeam });

  draft.revealAt = calledAt;
  draft.highlight = [Math.max(0, breakAt - 0.8), calledAt + 0.8];
  draft.shot({ t: breakAt + 0.7, kind: "infield_action", subject: role });
  showCall(draft);
  return draft.call!.until;
};
