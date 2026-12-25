import type { MotionName } from "@blipit/scene3d/motion/types";
import type { Cosmetic } from "@blipit/scene3d/timeline/cosmetic";
import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";
import type { ActorRole, CrowdReaction, OrganPiece, Pacing } from "@blipit/scene3d/timeline/types";
import type { State } from "@feat/gameplay/context/index";
import type { PitchEvent, PlayEvent, StealEvent } from "@feat/gameplay/context/playEvents";

import type { Assembly } from "./assemble";
import { everyoneWaits } from "./baserunning";
import { showCall } from "./calls";
import type { Occasion } from "./coverage";
import { coverContact, coverTrot, coverWait } from "./coverage";
import type { Bag } from "./fielding";
import type { Delivery } from "./pitchSequence";
import { isUntouched } from "./pregame";
import type { ScriptDraft } from "./scriptDraft";
import { isTagUp, leadOnCatch } from "./tagUps";

/** How long the booth leaves to the stadium announcer, or to the music that opens a break. */
const BOOTH_WAITS: Partial<Record<Assembly["kind"], number>> = {
  first_pitch: 8,
  stretch: 6,
  new_half: 5,
};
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

  const wait = live > 16 ? (BOOTH_WAITS[kind] ?? 0) : 0;
  draft.cue({
    t: wait || Math.min(0.4, ready / 4),
    kind: "booth",
    // Straight from the introductions to the first hitter.
    beat: kind === "same_batter" && isUntouched(before) ? "matchup" : boothOpening(kind),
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

/**
 * Seconds after contact to look at the outfielder, and the least that look must last while the
 * ball is still up.
 */
const CHASE = { after: 2.4, atLeast: 1.3 };

/** When a batted ball first comes down, clears the wall or is caught, and when somebody has it. */
const flightOf = ({ ball, revealAt }: ScriptDraft, contactAt: number) => {
  const hit = ball.find(({ kind, t0 }) => kind === "flight" && t0 >= contactAt - 0.01);
  const held = ball.find(({ kind, t0 }) => kind === "held" && t0 > contactAt);
  const lands = hit?.t1 ?? contactAt;
  return { down: Math.min(lands, revealAt), lands, gathered: held?.t0 ?? null };
};

/**
 * When to go to whoever is after a ball hit past the infield, or null to stay with the ball. It
 * goes by what everybody can see, how long the ball stays up, and never by how the play ends: a
 * cut that only came on hits would give them away.
 */
const chaseAt = (contactAt: number, down: number, caught: boolean): number | null => {
  const t = contactAt + CHASE.after;
  if (down >= t + CHASE.atLeast) return t;
  return caught ? null : Math.max(t, down + 0.3);
};

/** Seconds the picture stays on a catch before it goes to the runner who leaves on it. */
const CATCH_SEEN = 0.3;

/** Seconds that the look at the outfielder lasts even if the ball is gone before. */
const SHORTEST = 1;

/** Seconds after contact to look at a runner who waits on the bag, and for how long. */
const LOOKS = { at: 1.8, lasts: 1.5 };

/** The runner farthest along who does this. */
const leadDoing = (draft: ScriptDraft, doing: MotionName): ActorRole | null =>
  (["runner_3", "runner_2", "runner_1"] as const).find((role) =>
    draft.actors.get(role)?.track.segments.some(({ motion }) => motion === doing),
  ) ?? null;
/** Whoever is back on a bag, unless only somebody who knows how the play ends would be. */
const onBag = (draft: ScriptDraft, contactAt: number): ActorRole | null => {
  const who = leadDoing(draft, "runner_tag");
  const hit = draft.ball.find(({ kind, t0 }) => kind === "flight" && t0 >= contactAt - 0.01);
  if (!who || hit?.kind !== "flight") return null;
  const fly = { hang: hit.t1 - contactAt, metres: Math.hypot(hit.to[0], hit.to[2]) };
  return everyoneWaits((Number(who.at(-1)) - 1) as Bag, fly) ? who : null;
};

/** How often a home run for the home side is also seen on the park's big screen. */
const ON_SCREEN = 0.4;

/** Follow the ball once it is hit. */
export const directContact = (
  draft: ScriptDraft,
  event: PitchEvent,
  { contactAt, vary, pacing }: { contactAt: number; vary: Cosmetic; pacing: Pacing },
): void => {
  draft.cue({ t: contactAt, kind: "booth", beat: "contact" });
  const deep = draft.hit?.fielder?.endsWith("F") === true || event.result === "homerun";
  const cover = coverContact(deep);
  draft.shot({ t: contactAt + 0.32, kind: cover, subject: "ball" });
  // Late in a fly ball the story is whoever is running under it.
  const under = draft.hit?.fielder;
  const { down, lands, gathered } = flightOf(draft, contactAt);
  const chase = deep ? chaseAt(contactAt, down, gathered === down) : null;
  if (under && chase !== null && draft.revealAt > chase + 1) {
    // Past the infield there is only grass around the ball: show who is going after it.
    // On the high ones there is time to see who waits on a bag. It comes whether or not the ball is
    // caught or gone, and before anybody could tell.
    const waiting =
      lands > contactAt + LOOKS.at + LOOKS.lasts + CHASE.atLeast ? onBag(draft, contactAt) : null;
    if (waiting) draft.shot({ t: contactAt + LOOKS.at, kind: "runner", subject: waiting });
    const back = waiting ? contactAt + LOOKS.at + LOOKS.lasts : chase;
    draft.shot({ t: back, kind: "outfield_high", subject: under });
    // Over the wall it goes: where does it land?
    if (event.result === "homerun")
      draft.shot({ t: Math.max(draft.revealAt, back + SHORTEST), kind: cover, subject: "ball" });
  }
  // A runner who tags up goes the moment the ball is caught: that is where the play is now.
  const lead = leadOnCatch(event);
  const tagging: ActorRole | null =
    lead === null ? leadDoing(draft, "runner_tag_break") : `runner_${(lead + 1) as 1 | 2 | 3}`;
  if (tagging && gathered === down) {
    draft.shot({ t: gathered + CATCH_SEEN, kind: "runner", subject: tagging });
    // Everybody is on their feet for the race, however it ends.
    draft.cue({
      t: gathered + CATCH_SEEN,
      kind: "crowd",
      reaction: "anticipate",
      intensity: 0.8,
      favors: event.battingTeam,
    });
  }
  // Extra-base hits end on the runner reaching the bag, not on the outfielder throwing. A triple
  // is about whether he keeps going, so it stays with him from second base on.
  if (event.result === "double" || event.result === "triple") {
    const race = draft.revealAt - (event.result === "triple" ? 5 : 2.2);
    // Not before the ball is picked up, if that leaves time for the race to the bag.
    const picked = Math.min(draft.revealAt - 1.6, (gathered ?? race) + 0.5);
    draft.shot({ t: Math.max(down + 0.3, race, picked), kind: "runner", subject: "batter" });
  }
  // The same on a ball that an outfielder drops, once somebody has picked it up.
  if (event.result === "reached_on_error" && deep && gathered !== null)
    draft.shot({
      t: Math.max(down + 0.3, Math.min(draft.revealAt - 1.6, gathered + 0.5)),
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
    // Its own source of chance, so that cutting differently never changes what the players do.
    const { before, seq, battingTeam } = event;
    const taste = cosmeticFor(`trot:${before.gameInstanceId ?? ""}:${seq}`);
    // At the fastest speed the play is over before the picture could come back to the hitter.
    const onScreen = battingTeam === 1 && pacing !== "fast" && taste.chance(ON_SCREEN);
    for (const { after, look } of coverTrot(vary, onScreen))
      draft.shot({ t: draft.revealAt + after, ...look });
  }
  showCall(draft);
};

/** A great play is called to the end, and the last out of an inning still has to be counted. */
const GREAT_CALL_SECONDS = { out: 4.8, lastOut: 6.8 } as const;

/** That a runner moved up on the out is told before anybody else talks. */
const MOVED_UP_SECONDS = 2.4;

/** Did a ground ball that cost an out also move a runner along? */
const isMovedUp = (event: PlayEvent): boolean =>
  event.kind === "pitch" &&
  event.result === "ground_out" &&
  event.runs === 0 &&
  !event.endsHalf &&
  !event.endsGame &&
  event.moves.some(
    ({ from, to }) => typeof from === "number" && typeof to === "number" && to > from,
  );

/** Until when the picture stays, so that the booth can finish telling an out like that. */
export const talkUntil = (draft: ScriptDraft, event: PlayEvent, pacing: Pacing): number => {
  if (pacing !== "realistic" || !isMovedUp(event)) return 0;
  const lastWord = Math.max(...draft.cues.map(({ t, kind }) => (kind === "booth" ? t : 0)));
  return Math.max(draft.revealAt + 3 + MOVED_UP_SECONDS, lastWord + 1);
};

/** Crowd, organ and booth answer the outcome, never before it is public. */
export const directResult = (draft: ScriptDraft, event: PlayEvent, pacing: Pacing): void => {
  const t = draft.revealAt;
  draft.cue({ t, kind: "reveal" });
  const announced = event.kind === "pitching_change" && pacing === "realistic";
  draft.cue({ t: t + (announced ? PA_CHANGE_SECONDS : 0.05), kind: "booth", beat: "result" });
  if (event.kind !== "pitch" && event.kind !== "steal") return;
  const big = draft.significance;
  const homer = event.kind === "pitch" && event.result === "homerun";
  const offense = event.battingTeam;
  const defense = (1 - offense) as 0 | 1;
  const good = event.kind === "steal" ? event.success : event.outs === 0 && event.result !== null;
  // Nobody claps for a hitter in pain; what the crowd does about that comes with the blow.
  const plunked = event.kind === "pitch" && event.recorded?.call === "hitBatter" && !event.runs;
  const reaction: CrowdReaction | null =
    plunked || (event.kind === "pitch" && !event.result)
      ? null
      : big > 0.65
        ? "roar"
        : big > 0.2
          ? "cheer"
          : "applause";
  // The side that gives up an out for a run, or for the next base, is the one that cheers.
  const gained = event.kind === "pitch" && event.outs === 1 && (event.runs > 0 || isTagUp(event));
  const favors = good || gained ? offense : defense;
  if (reaction)
    draft.cue({ t: t + 0.1, kind: "crowd", reaction, intensity: Math.max(0.3, big), favors });
  else if (event.kind === "pitch" && event.outcome !== "foul")
    draft.cue({ t: t + 0.1, kind: "crowd", reaction: "murmur", intensity: 0.25, favors: null });
  // The organist plays for the home side only.
  if (event.kind === "pitch" && favors === 1 && pacing !== "fast") {
    if (event.result === "homerun")
      draft.cue({ t: t + 0.8, kind: "organ", piece: "homerun", maxDuration: 14 });
    else if (event.result === "strikeout" && event.outs > 0)
      draft.cue({ t: t + 1, kind: "organ", piece: "strikeout", maxDuration: 4 });
    else if (event.runs > 0) draft.cue({ t: t + 1, kind: "organ", piece: "run", maxDuration: 6 });
  }
  // A run needs the time for who scored and what the score is. After a home run there is plenty.
  const runs = event.runs > 0;
  const last = event.endsHalf || event.endsGame;
  const great = draft.hit?.great && pacing === "realistic";
  const greatCall = GREAT_CALL_SECONDS[last ? "lastOut" : "out"];
  const isSplit = draft.cues.some(
    (cue) => cue.kind === "booth" && (cue.beat === "caught" || cue.beat === "second_out"),
  );
  const movedUp = pacing === "realistic" && isMovedUp(event);
  // The rest of a double play, and then that the inning is over.
  const splitCall = last && event.outs === 2 ? GREAT_CALL_SECONDS.out : 3;
  const call = isSplit ? splitCall : great ? greatCall : 3;
  const outOnly = call + (movedUp ? MOVED_UP_SECONDS : 0);
  const talkAt = runs && pacing !== "fast" ? 7 : outOnly;
  if (big >= 0.25 && (!runs || homer))
    draft.cue({ t: t + talkAt, kind: "booth", beat: "aftermath" });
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
  // The umpire's signal is seen to its end first.
  const from = Math.max(draft.revealAt + 0.9, draft.call?.until ?? 0);
  const t = Math.max(from, Math.min(actor.idleFrom, draft.revealAt + 2));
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
