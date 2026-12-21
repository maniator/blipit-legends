import type { PitchEvent, PlayEvent, StealEvent } from "@feat/gameplay/context/playEvents";

import type { Assembly } from "./assemble";
import type { Cosmetic } from "./cosmetic";
import type { Delivery } from "./pitchSequence";
import type { ScriptDraft } from "./scriptDraft";
import type { CrowdReaction, Pacing } from "./types";

/** Cameras, booth, crowd and organ for the time before the pitch. */
export const directBuildUp = (
  draft: ScriptDraft,
  event: PitchEvent | StealEvent,
  { assembly, delivery, vary }: { assembly: Assembly; delivery: Delivery; vary: Cosmetic },
): void => {
  const { kind, ready } = assembly;
  const { before } = event;
  draft.shots.length = 0;
  const live = Math.max(0.4, delivery.release - 2.3);
  const pressure = before.outs === 2 || before.strikes === 2 || before.baseLayout[1];

  if (kind === "stretch") {
    directStretch(draft, live);
  } else if (kind === "new_half" || kind === "opening" || kind === "first_pitch") {
    draft.shot({ t: 0, kind: "overview", subject: null });
    if (live > 9) {
      draft.shot({ t: live * 0.36, kind: "dugout", subject: "batter" });
      draft.shot({ t: live * 0.58, kind: "crowd", subject: null });
      draft.shot({ t: live * 0.76, kind: "pitcher_close", subject: "P" });
    }
    if (kind === "first_pitch") {
      draft.cue({ t: 0.4, kind: "organ", piece: "pregame", maxDuration: Math.max(2, live - 3) });
      draft.cue({ t: Math.max(0, live - 0.8), kind: "umpire", call: "play_ball" });
    }
    if (kind === "new_half")
      draft.cue({
        t: 0.4,
        kind: "organ",
        piece: "half_inning",
        maxDuration: Math.max(2, live - 4),
      });
  } else if (kind === "new_batter") {
    draft.shot({ t: 0, kind: "wide", subject: null });
    if (live > 5) {
      draft.shot({ t: live * 0.25, kind: "batter_close", subject: "batter" });
      draft.shot({ t: live * 0.7, kind: "pitcher_close", subject: "P" });
    }
    if (before.atBat === 1 && live > 5)
      draft.cue({ t: 0.6, kind: "organ", piece: "at_bat", maxDuration: live - 2.5 });
  } else {
    const cutaway = live > 4 && vary.chance(0.22);
    const first = cutaway
      ? vary.pick(["crowd", "dugout", "wide"] as const)
      : vary.pick(["pitcher_close", "batter_close", "center_field"] as const);
    draft.shot({ t: 0, kind: first, subject: first === "batter_close" ? "batter" : "P" });
    if (live > 4 && vary.chance(0.6))
      draft.shot({
        t: live * 0.5,
        kind: first === "batter_close" ? "pitcher_close" : "batter_close",
        subject: first === "batter_close" ? "P" : "batter",
      });
    if (live > 5 && vary.chance(0.3)) {
      const piece = pressure ? (before.atBat === 1 ? "charge" : "tension") : "clap";
      draft.cue({ t: 0.8, kind: "organ", piece, maxDuration: live - 2 });
    }
  }
  const look = before.baseLayout[0] && vary.chance(0.25) ? "behind_pitcher" : "center_field";
  draft.shot({ t: live, kind: event.kind === "steal" ? "wide" : look, subject: null });

  draft.cue({ t: Math.min(0.4, ready / 4), kind: "booth", beat: boothOpening(kind) });
  draft.cue({ t: delivery.release - 1.2, kind: "booth", beat: "windup" });
  if (pressure)
    draft.cue({
      t: Math.max(0, ready - 1),
      kind: "crowd",
      reaction: before.strikes === 2 && before.outs === 2 ? "cheer" : "anticipate",
      intensity: 0.55,
      favors: null,
    });
};

/** Everyone stands, the organ plays, and the crowd gets the pictures. */
const directStretch = (draft: ScriptDraft, live: number): void => {
  draft.cue({ t: 0.5, kind: "organ", piece: "stretch", maxDuration: Math.max(2, live - 2) });
  draft.cue({ t: 0.8, kind: "crowd", reaction: "stretch", intensity: 1, favors: null });
  const cuts = ["overview", "crowd", "wide", "dugout", "crowd", "pitcher_close"] as const;
  cuts.forEach((kind, i) =>
    draft.shot({
      t: (live * i) / cuts.length,
      kind,
      subject: kind === "pitcher_close" ? "P" : null,
    }),
  );
};

const boothOpening = (kind: Assembly["kind"]) => {
  if (kind === "new_half") return "half_break" as const;
  if (kind === "stretch") return "stretch" as const;
  if (kind === "opening" || kind === "first_pitch") return "welcome" as const;
  return kind === "new_batter" ? ("matchup" as const) : ("between_pitches" as const);
};

/** Follow the ball once it is hit. */
export const directContact = (draft: ScriptDraft, event: PitchEvent, contactAt: number): void => {
  draft.cue({ t: contactAt, kind: "booth", beat: "contact" });
  const landing = draft.hit?.fielder?.endsWith("F") || event.result === "homerun";
  draft.shot({
    t: contactAt + 0.32,
    kind: landing ? "outfield_track" : "infield_action",
    subject: "ball",
  });
  // Extra-base hits end on the runner reaching the bag, not on the outfielder throwing.
  if (event.result === "double" || event.result === "triple")
    draft.shot({
      t: Math.max(contactAt + 2.4, draft.revealAt - 2.2),
      kind: "runner",
      subject: "batter",
    });
  if (event.contact === "deep_fly" || event.contact === "medium_fly" || event.result === "homerun")
    draft.cue({
      t: contactAt + 0.5,
      kind: "crowd",
      reaction: "gasp",
      intensity: 0.7,
      favors: event.battingTeam,
    });
  if (event.result === "homerun") {
    draft.shot({ t: draft.revealAt + 1.6, kind: "runner", subject: "batter" });
    draft.shot({ t: draft.revealAt + 6, kind: "crowd", subject: null });
    draft.shot({ t: draft.revealAt + 8.5, kind: "runner", subject: "batter" });
  }
};

/** Crowd, organ and booth answer the outcome, never before it is public. */
export const directResult = (draft: ScriptDraft, event: PlayEvent, pacing: Pacing): void => {
  const t = draft.revealAt;
  draft.cue({ t, kind: "reveal" });
  draft.cue({ t: t + 0.05, kind: "booth", beat: "result" });
  if (event.kind !== "pitch" && event.kind !== "steal") return;
  const big = draft.significance;
  const offense = event.battingTeam;
  const defense = (1 - offense) as 0 | 1;
  const good = event.kind === "steal" ? event.success : event.outs === 0 && event.result !== null;
  const reaction: CrowdReaction | null =
    event.kind === "pitch" && !event.result
      ? null
      : big > 0.65
        ? "roar"
        : big > 0.2
          ? "cheer"
          : "applause";
  const favors = good ? offense : defense;
  if (reaction)
    draft.cue({ t: t + 0.1, kind: "crowd", reaction, intensity: Math.max(0.3, big), favors });
  else if (event.kind === "pitch" && event.outcome !== "foul")
    draft.cue({ t: t + 0.1, kind: "crowd", reaction: "murmur", intensity: 0.25, favors: null });
  // The organist plays for the home side only.
  if (event.kind === "pitch" && favors === 1 && pacing !== "fast") {
    if (event.result === "homerun")
      draft.cue({ t: t + 0.8, kind: "organ", piece: "homerun", maxDuration: 14 });
    else if (event.result === "strikeout")
      draft.cue({ t: t + 1, kind: "organ", piece: "strikeout", maxDuration: 4 });
    else if (event.runs > 0) draft.cue({ t: t + 1, kind: "organ", piece: "run", maxDuration: 6 });
  }
  if (big >= 0.25) draft.cue({ t: t + 3, kind: "booth", beat: "aftermath" });
};
