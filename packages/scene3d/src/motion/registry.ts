import * as afterSwing from "./clips/afterSwing";
import * as batting from "./clips/batting";
import * as betweenBat from "./clips/betweenBat";
import * as betweenField from "./clips/betweenField";
import * as battery from "./clips/betweenPitcher";
import * as catching from "./clips/catching";
import * as celebrating from "./clips/celebrating";
import * as everyone from "./clips/everyone";
import * as air from "./clips/fieldAir";
import * as base from "./clips/fieldBase";
import { fieldDive } from "./clips/fieldDive";
import * as ground from "./clips/fieldGround";
import { fieldLayout } from "./clips/fieldLayout";
import { fieldShuffle } from "./clips/fieldShuffle";
import * as wall from "./clips/fieldWall";
import * as habits from "./clips/habits";
import * as liveBall from "./clips/liveBall";
import * as pitching from "./clips/pitching";
import * as plunked from "./clips/plunked";
import * as rail from "./clips/rail";
import * as running from "./clips/running";
import type { ClipBuilder } from "./clips/shared";
import * as sliding from "./clips/sliding";
import * as umpiring from "./clips/umpiring";
import { type Gait, JOG, RUN, WALK } from "./gait";
import type { MotionName } from "./types";

export type LocomotionName = "walk" | "jog" | "run" | "bat_walk" | "walk_greet" | "field_catch_run";

export const GAITS: Record<LocomotionName, Gait> = {
  walk: WALK,
  jog: JOG,
  run: RUN,
  bat_walk: WALK,
  walk_greet: WALK,
  field_catch_run: RUN,
};
export const isLocomotion = (name: MotionName): name is LocomotionName => name in GAITS;

export const CLIPS: Record<Exclude<MotionName, LocomotionName>, ClipBuilder> = {
  pitch_set: pitching.pitchSet,
  pitch_windup: pitching.pitchWindup,
  pitch_stretch: pitching.pitchStretch,
  pitch_recover: pitching.pitchRecover,
  catcher_crouch: catching.catcherCrouch,
  catcher_receive: catching.catcherReceive,
  catcher_throw: catching.catcherThrow,
  umpire_ready: catching.umpireReady,
  umpire_strike: umpiring.umpireStrike,
  umpire_strikeout: umpiring.umpireStrikeout,
  umpire_out: umpiring.umpireOut,
  umpire_safe: umpiring.umpireSafe,
  umpire_foul: umpiring.umpireFoul,
  umpire_fair: umpiring.umpireFair,
  bat_stance: batting.batStance,
  bat_swing: batting.batSwing,
  bat_take: batting.batTake,
  bat_bunt: batting.batBunt,
  bat_recover: afterSwing.batRecover,
  bat_bunt_run: afterSwing.batBuntRun,
  bat_drop_run: batting.batDropRun,
  field_ready: ground.fieldReady,
  field_ground: ground.fieldGround,
  field_backhand: ground.fieldBackhand,
  field_shuffle: fieldShuffle,
  field_dive: fieldDive,
  field_catch_high: air.fieldCatchHigh,
  field_leap: air.fieldLeap,
  field_layout: fieldLayout,
  field_wall_catch: wall.fieldWallCatch,
  field_wall_leap: wall.fieldWallLeap,
  field_throw: ground.fieldThrow,
  field_toss: ground.fieldToss,
  field_target: base.fieldTarget,
  field_stretch_first: base.fieldStretchFirst,
  field_tag: base.fieldTag,
  field_pivot: base.fieldPivot,
  runner_lead: running.runnerLead,
  runner_break: running.runnerBreak,
  runner_tag: running.runnerTag,
  runner_tag_break: running.runnerTagBreak,
  slide_feet: sliding.slideFeet,
  slide_popup: sliding.slidePopup,
  slide_hook: sliding.slideHook,
  slide_head: sliding.slideHead,
  stand: everyone.stand,
  celebrate: celebrating.celebrate,
  dejected: celebrating.dejected,
  high_five: celebrating.highFive,
  clap: celebrating.clap,
  hop: celebrating.hop,
  handshake: celebrating.handshake,
  sit_bench: habits.sitBench,
  sit_habit: habits.sitHabit,
  sit_laugh: habits.sitLaugh,
  sit_talk_left: habits.sitTalkLeft,
  sit_talk_right: habits.sitTalkRight,
  sit_listen_left: habits.sitListenLeft,
  sit_listen_right: habits.sitListenRight,
  rail_lean: rail.railLean,
  rail_talk_left: rail.railTalkLeft,
  rail_talk_right: rail.railTalkRight,
  rail_listen_left: rail.railListenLeft,
  rail_listen_right: rail.railListenRight,
  warmup_throw: everyone.warmupThrow,
  pitch_rub: battery.pitchRub,
  pitch_rosin: battery.pitchRosin,
  pitch_sign_nod: battery.pitchSignNod,
  pitch_sign_shake: battery.pitchSignShake,
  catcher_signs: battery.catcherSigns,
  catcher_rise: battery.catcherRise,
  catcher_squat: battery.catcherSquat,
  catcher_point: battery.catcherPoint,
  mound_talk: battery.moundTalk,
  bat_rest: betweenBat.batRest,
  bat_step_out: betweenBat.batStepOut,
  bat_plunked_high: plunked.batPlunkedHigh,
  bat_plunked_low: plunked.batPlunkedLow,
  bat_plunked_arm: plunked.batPlunkedArm,
  bat_plunked_tough: plunked.batPlunkedTough,
  bat_plunked_stare: plunked.batPlunkedStare,
  bat_plunked_hop: plunked.batPlunkedHop,
  bat_plunked_knee: plunked.batPlunkedKnee,
  bat_plunked_fall: plunked.batPlunkedFall,
  bat_plunked_fired: plunked.batPlunkedFired,
  bat_step_in: betweenBat.batStepIn,
  bat_relax: betweenBat.batRelax,
  bat_leave: betweenBat.batLeave,
  bat_gloves: betweenBat.batGloves,
  bat_loosen: betweenBat.batLoosen,
  bat_twist: betweenBat.batTwist,
  field_smooth: betweenField.fieldSmooth,
  field_creep: betweenField.fieldCreep,
  field_punch: betweenField.fieldPunch,
  field_outs: betweenField.fieldOuts,
  field_catch_chest: betweenField.fieldCatchChest,
  idle_cap: betweenField.idleCap,
  idle_hips: betweenField.idleHips,
  idle_stretch: betweenField.idleStretch,
  idle_look: betweenField.idleLook,
  idle_fidget: betweenField.idleFidget,
  pitch_spent: habits.pitchSpent,
  habit_face: habits.habitFace,
  habit_cap: habits.habitCap,
  habit_think: habits.habitThink,
  habit_spit: habits.habitSpit,
  umpire_rise: betweenField.umpireRise,
  umpire_crouch: betweenField.umpireCrouch,
  umpire_dust: betweenField.umpireDust,
  umpire_count: betweenField.umpireCount,
  runner_settle: betweenField.runnerSettle,
  runner_extend: betweenField.runnerExtend,
  runner_retreat: betweenField.runnerRetreat,
  field_watch: liveBall.fieldWatch,
  field_drift: liveBall.fieldDrift,
  field_fake: liveBall.fieldFake,
  coach_wave: liveBall.coachWave,
  coach_stop: liveBall.coachStop,
};
