import type { State } from "@feat/gameplay/context/index";
import type { PitchEvent, PlayEvent, StealEvent } from "@feat/gameplay/context/playEvents";

import type { Assembly } from "./assemble";
import type { Cosmetic } from "./cosmetic";
import { cosmeticFor } from "./cosmetic";
import type { Occasion } from "./coverage";
import { coverContact, coverTrot, coverWait } from "./coverage";
import type { Delivery } from "./pitchSequence";
import type { ScriptDraft } from "./scriptDraft";
import type { CrowdReaction, OrganPiece, Pacing } from "./types";

const PA_SECONDS: Partial<Record<Assembly["kind"], number>> = { first_pitch: 8, stretch: 6 };
const PA_CHANGE_SECONDS = 6;
/** Back on the pitching shot this long before the pitch, when there is time to be. */
const BACK_BEFORE = { usual: 3, hurried: 2.3 };

/** Cameras, booth, crowd and organ for the time before the pitch. */
export const directBuildUp = (
  draft: ScriptDraft,
  event: PitchEvent | StealEvent,
  { assembly, delivery, vary }: { assembly: Assembly; delivery: Delivery; vary: Cosmetic },
): void => {
  const { kind, ready } = assembly;
  const { before } = event;
  draft.shots.length = 0;
  const { release } = delivery;
  const live = Math.max(0.4, release - (release > 8 ? BACK_BEFORE.usual : BACK_BEFORE.hurried));
  const pressure = before.outs === 2 || before.strikes === 2 || before.baseLayout[1];

  const occasion: Occasion =
    kind === "stretch" || kind === "new_batter"
      ? kind
      : kind === "same_batter"
        ? "between_pitches"
        : "break";
  // The crew's own choices, so that cutting differently never changes what the players do.
  const cuts = cosmeticFor(`cuts:${vary.next()}`);
  const looks = coverWait(before, { occasion, seconds: live, vary: cuts });
  // Nobody cuts to a metronome.
  const shares = looks.map(() => cuts.range(0.75, 1.25));
  const whole = shares.reduce((sum, share) => sum + share, 0);
  let t = 0;
  looks.forEach((look, i) => {
    draft.shot({ t, ...look });
    t += (live * shares[i]) / whole;
  });
  playIn(draft, before, { kind, live, vary });
  // A hitter's first pitch with somebody on second starts wide enough to remind us of the runner.
  const opens = kind === "new_batter" && Boolean(before.baseLayout[1]);
  // The same picture before a steal as before any pitch, or it would give the runner away.
  draft.shot({ t: live, kind: "center_field", subject: null, opens });

  // The booth lets the public-address announcer finish.
  const announced = live > 16 ? (PA_SECONDS[kind] ?? 0) : 0;
  draft.cue({
    t: announced || Math.min(0.4, ready / 4),
    kind: "booth",
    beat: boothOpening(kind),
  });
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

/** What the organist and umpire do with the wait. */
const playIn = (
  draft: ScriptDraft,
  before: State,
  { kind, live, vary }: { kind: Assembly["kind"]; live: number; vary: Cosmetic },
): void => {
  const organ = (t: number, piece: OrganPiece, maxDuration: number) =>
    draft.cue({ t, kind: "organ", piece, maxDuration });
  const homeBats = before.atBat === 1;
  if (kind === "stretch") {
    organ(0.5, "stretch", Math.max(2, live - 2));
    draft.cue({ t: 0.8, kind: "crowd", reaction: "stretch", intensity: 1, favors: null });
  } else if (kind === "first_pitch") {
    organ(0.4, "pregame", Math.max(2, live - 3));
    draft.cue({ t: Math.max(0, live - 0.8), kind: "umpire", call: "play_ball" });
  } else if (kind === "new_half") {
    organ(0.4, "half_inning", Math.max(2, live - 4));
  } else if (kind === "new_batter" && homeBats && live > 5) {
    organ(0.6, "at_bat", live - 2.5);
  } else if (kind === "same_batter" && live > 5 && vary.chance(0.34)) {
    const tense = before.outs === 2 || before.strikes === 2 || before.baseLayout[1];
    const pieces: OrganPiece[] = tense ? ["tension", "clap"] : ["clap", "clap", "at_bat"];
    organ(0.8, homeBats && tense ? vary.pick(["charge", "clap"]) : vary.pick(pieces), live - 2);
  }
};

const boothOpening = (kind: Assembly["kind"]) => {
  if (kind === "new_half") return "half_break" as const;
  if (kind === "stretch") return "stretch" as const;
  if (kind === "opening" || kind === "first_pitch") return "welcome" as const;
  return kind === "new_batter" ? ("matchup" as const) : ("between_pitches" as const);
};

/** Seconds after contact to look at the outfielder, and before a home run lands to look away. */
const CHASE = { after: 2.4, leaves: 1.1 };

/** Follow the ball once it is hit. */
export const directContact = (
  draft: ScriptDraft,
  event: PitchEvent,
  { contactAt, vary }: { contactAt: number; vary: Cosmetic },
): void => {
  draft.cue({ t: contactAt, kind: "booth", beat: "contact" });
  const deep = draft.hit?.fielder?.endsWith("F") === true || event.result === "homerun";
  const cover = coverContact(deep);
  draft.shot({ t: contactAt + 0.32, kind: cover, subject: "ball" });
  // Late in a fly ball the story is whoever is running under it.
  const under = draft.hit?.fielder;
  const flight = draft.revealAt - contactAt;
  if (event.result === "fly_out" && deep && under && flight > 3)
    draft.shot({ t: draft.revealAt - 1.9, kind: cover, subject: under });
  if (event.result !== "fly_out" && deep && under?.endsWith("F") && flight > CHASE.after + 1.5) {
    // Past the infield there is only grass around the ball: show who is going after it.
    draft.shot({ t: contactAt + CHASE.after, kind: "outfield_high", subject: under });
    if (event.result === "homerun")
      draft.shot({ t: draft.revealAt - CHASE.leaves, kind: cover, subject: "ball" });
  }
  // Extra-base hits end on the runner reaching the bag, not on the outfielder throwing. A triple
  // is about whether he keeps going, so it stays with him from second base on.
  if (event.result === "double" || event.result === "triple")
    draft.shot({
      t: Math.max(contactAt + 2.4, draft.revealAt - (event.result === "triple" ? 5 : 2.2)),
      kind: "runner",
      subject: "batter",
    });
  // Once the ball is on its way back in, the question is whether the hitter tries for more.
  if (event.result === "single" && deep)
    draft.shot({
      t: Math.max(contactAt + 3, draft.revealAt - 0.5),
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
    for (const { after, look } of coverTrot(vary))
      draft.shot({ t: draft.revealAt + after, ...look });
  }
};

/** Crowd, organ and booth answer the outcome, never before it is public. */
export const directResult = (draft: ScriptDraft, event: PlayEvent, pacing: Pacing): void => {
  const t = draft.revealAt;
  draft.cue({ t, kind: "reveal" });
  const announced = event.kind === "pitching_change" && pacing === "realistic";
  draft.cue({ t: t + (announced ? PA_CHANGE_SECONDS : 0.05), kind: "booth", beat: "result" });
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

/** Seconds a face is on the air. */
const FACE_SECONDS = 2.2;

/** Seconds on the fielder who made the play. */
const HERO_SECONDS = 2;

/** Whoever made the last out, once he has finished making it. */
const showHero = (draft: ScriptDraft, { result }: PitchEvent): number => {
  const hero = draft.hit?.fielder;
  if (!hero || result === "sacrifice_fly") return 0;
  const actor = draft.get(hero);
  const t = Math.max(draft.revealAt + 0.9, Math.min(actor.idleFrom, draft.revealAt + 2));
  if (actor.track.visible[1] < t + HERO_SECONDS) return 0;
  draft.shot({ t, kind: "player_close", subject: hero });
  return t + HERO_SECONDS;
};

/**
 * A look at the hitter's face after a big hit, the pitcher's after a run scores on an out, or the
 * fielder who made a play. Returns when the picture may change again.
 */
export const showFeeling = (
  draft: ScriptDraft,
  event: PitchEvent | StealEvent,
  pacing: Pacing,
): number => {
  if (event.kind !== "pitch" || event.outcome !== "in_play" || event.endsGame) return 0;
  if (event.outs > 0 && event.runs === 0)
    return pacing === "realistic" && !event.endsHalf ? showHero(draft, event) : 0;
  const long = event.result === "double" || event.result === "triple";
  if (event.result === "homerun" || (!long && event.runs === 0)) return 0;
  const subject = event.outs > 0 ? "P" : "batter";
  const actor = draft.get(subject);
  // Not while they are still running.
  const t = Math.max(draft.revealAt + 1.2, Math.min(actor.idleFrom, draft.revealAt + 2.6));
  if (actor.track.visible[1] < t + FACE_SECONDS) return 0;
  draft.shot({ t, kind: "face_close", subject });
  return t + FACE_SECONDS;
};
