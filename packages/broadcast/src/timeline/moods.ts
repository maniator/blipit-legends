import type { Vec3 } from "@blipit/scene3d/field/geometry";
import { HOME, RUBBER } from "@blipit/scene3d/field/geometry";
import { getMotionInfo } from "@blipit/scene3d/motion";
import type { FaceCue, Mood } from "@blipit/scene3d/renderer/types";
import { cosmeticFor, styleOf } from "@blipit/scene3d/timeline/cosmetic";
import { sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { BattedResult, PlayEvent } from "@feat/gameplay/context/playEvents";

import { deliveryOf } from "./delivery";
import { mouthFor } from "./mouths";
import type { PlunkReaction } from "./plunkReaction";
import { GOES_DOWN, isPlunkReaction } from "./plunkReaction";
import { weariness } from "./weariness";

/**
 * What people feel about a play, for the few faces a close-up shows. Nobody reacts before the
 * outcome is public, and everything comes from typed event fields.
 */

/** How good each result is for the side at bat: -1 dreadful … 1 wonderful. */
const RESULTS: Record<BattedResult | "walk" | "strikeout", number> = {
  homerun: 1,
  triple: 0.8,
  double: 0.65,
  single: 0.4,
  walk: 0.25,
  sacrifice_fly: 0.1,
  sacrifice_bunt: 0.1,
  fielders_choice: -0.3,
  reached_on_error: 0.35,
  ground_out: -0.4,
  fly_out: -0.4,
  pop_out: -0.5,
  line_out: -0.5,
  bunt_out: -0.45,
  strikeout: -0.65,
  double_play: -0.75,
};
const clamp = (value: number, low = 0, high = 1): number => Math.min(high, Math.max(low, value));

/** The event through the eyes of the side at bat. */
export const fortune = (event: PlayEvent): number => {
  if (event.kind === "steal") return event.success ? 0.5 : -0.6;
  if (event.kind !== "pitch") return 0;
  const { score } = event.after;
  if (event.endsGame) return score[event.battingTeam] > score[1 - event.battingTeam] ? 1 : -1;
  if (event.result) return clamp(RESULTS[event.result] + 0.2 * event.runs, -1, 1);
  if (event.outcome === "swinging_strike") return -0.22;
  return event.outcome === "called_strike" ? -0.18 : 0;
};

/** How much of it is theirs: the man who did it feels it most. */
const share = ({ role }: ActorTrack, event: PlayEvent, defending: boolean): number => {
  const decided = event.kind !== "pitch" || event.result !== null;
  if (role === "batter") return event.kind === "steal" ? 0.4 : 1;
  if (role === "P") return 0.85;
  // A strike more or less only matters to the two who are fighting over it.
  if (!decided) return role === "C" ? 0.5 : 0;
  if (event.kind === "steal" && role.startsWith("runner")) return 1;
  return defending ? 0.55 : 0.75;
};

/** Metres per second that leave a player breathing hard, and how long that shows. */
const SPRINT = 5;
const WINDED = 7;
const winded = (track: ActorTrack, time: number): number => {
  for (let ago = 0; ago < WINDED; ago += 0.5) {
    if (time - ago < 0) return 0;
    if (sampleRoot(track, time - ago).speed > SPRINT) return 1 - ago / WINDED;
  }
  return 0;
};

/** A shout is short and turns into a grin. Only at the height of it does another one follow. */
const shouts = (since: number, strength: number): boolean =>
  since < 1.4 || (strength > 0.9 && since % 3.7 < 0.8);
/** 0 before the news arrives, 1 while it is fresh, gone once the next pitch is near. */
const freshness = (since: number, lasts = 8): number => {
  if (since <= 0) return 0;
  return since < 0.4 ? since / 0.4 : 1 - clamp((since - lasts) / 8);
};
const isBig = (event: PlayEvent): boolean =>
  (event.kind === "pitch" && (event.result === "homerun" || event.endsGame)) ||
  (event.kind === "steal" && event.endsGame);
/** Seconds a home run or a win keeps a team smiling: the whole way around and the welcome. */
const JOY = 40;
/** The other side takes it hard for this long. */
const GLOOM = 28;
/** After the first shout it settles into a grin … */
const GRIN = 0.75;
/** … that breaks out again this near the plate, where the others wait. */
const WELCOME = 7;
const joyful = (track: ActorTrack, time: number, since: number): number => {
  const grin = 1 - (1 - GRIN) * clamp((since - 6) / 3);
  if (since < 9 || track.role === "P") return grin;
  const { at } = sampleRoot(track, time);
  const near = clamp((WELCOME - Math.hypot(at[0] - HOME[0], at[1] - HOME[1])) / 3);
  return grin + (1 - grin) * near;
};

/**
 * How a play leaves someone feeling: below zero is bad. `since` counts from the outcome, `time`
 * is where they are in that play, and `next` how far into the following one.
 */
const reaction = (
  { event }: PlayScript,
  track: ActorTrack,
  { since, time, next = 0 }: { since: number; time: number; next?: number },
): { feeling: number; felt: number; fresh: number; strength: number } => {
  const { team, playerId, role } = track;
  const delay = cosmeticFor(`mood:${event.seq}:${playerId ?? role}`).range(0.15, 0.7);
  const defending = team !== event.battingTeam;
  const feeling = fortune(event) * (defending ? -1 : 1) * share(track, event, defending);
  // Some wear their heart on their sleeve and some never give anything away.
  const felt = Math.abs(feeling) * (0.65 + 0.6 * styleOf(playerId));
  const fresh = since - delay;
  const joy =
    feeling > 0 && isBig(event)
      ? freshness(fresh, JOY) * joyful(track, time, fresh) * (1 - clamp(next / 6))
      : freshness(fresh, isBig(event) ? GLOOM : undefined);
  return { feeling, felt, fresh, strength: clamp(felt) * joy };
};

/** Seconds a pitch that got someone keeps hurting. */
const SORE = 2.6;
/** Seconds until something else shows on the faces of those who won't let it. */
const HIDES_IT: Partial<Record<PlunkReaction, { after: number; mood: Mood }>> = {
  bat_plunked_tough: { after: 0.7, mood: "focused" },
  bat_plunked_stare: { after: 0.75, mood: "annoyed" },
  bat_plunked_fired: { after: 0.6, mood: "shouting" },
};
/** They have had their say, and go to first as if nothing had been. */
const OVER_IT: ReadonlySet<PlunkReaction> = new Set(["bat_plunked_tough", "bat_plunked_fired"]);
/** The hitter a pitch got: it hurts, and then it rankles, first base or not. */
const soreness = (
  { event, duration }: PlayScript,
  track: ActorTrack,
  time: number,
): { mood: Mood; intensity: number } | null => {
  if (track.role !== "batter" || event.kind !== "pitch") return null;
  const blow = track.segments.find(({ motion }) => isPlunkReaction(motion));
  if (!blow || !isPlunkReaction(blow.motion)) return null;
  const since = time - blow.t0 + blow.offset - getMotionInfo(blow.motion).markers.contact!;
  if (since < 0) return null;
  const hides = HIDES_IT[blow.motion];
  // Whoever is down is so until they are up.
  const sore = GOES_DOWN.has(blow.motion) ? since + blow.t1 - time - 0.8 : SORE;
  if (hides && since > hides.after && since < sore) return { mood: hides.mood, intensity: 0.8 };
  if (since < sore) return { mood: "hurt", intensity: 1 - 0.6 * clamp((since - 1) / (sore - 1)) };
  // Winning the game that way makes up for it.
  if (event.endsGame || OVER_IT.has(blow.motion)) return null;
  return { mood: "annoyed", intensity: 0.5 * clamp((duration - time) / 3) };
};

const moodOf = (
  script: PlayScript,
  track: ActorTrack,
  time: number,
  earlier: PlayScript | null,
): { mood: Mood; intensity: number } => {
  const { revealAt } = script;
  const { team, playerId, role } = track;
  const sore = soreness(script, track, time);
  if (sore) return sore;
  if (team === null) return { mood: "focused", intensity: time < revealAt ? 0.35 : 0 };

  const style = styleOf(playerId);
  const now = reaction(script, track, { since: time - revealAt, time });
  // Close-ups mostly come between plays, when the last one still shows.
  const then =
    earlier &&
    reaction(earlier, track, {
      since: earlier.duration - earlier.revealAt + time,
      time: earlier.duration,
      next: time,
    });
  const { feeling, felt, fresh, strength } = then && then.strength > now.strength ? then : now;
  const breath = winded(track, time);
  if (strength > 0.12 && strength > breath * 0.45) {
    if (feeling < 0) return { mood: "annoyed", intensity: strength };
    const loud = felt > 0.75 && style > 0.35 && shouts(fresh, strength);
    return { mood: loud ? "shouting" : "happy", intensity: strength };
  }
  // Between pitches a worn-out pitcher can't hide it; he pulls himself together to throw.
  const worn = role === "P" ? weariness(script.event.before) : 0;
  const throws = worn > 0 ? deliveryOf(track) : null;
  // Tied to the throw, never to the result: how long that takes to come gives it away.
  const gathered = throws && time > throws.set && time < throws.release + 1 ? 0.4 : 1;
  const spent = Math.max(breath, worn * gathered);
  if (spent > 0.12) return { mood: "tired", intensity: spent };
  if (time > revealAt + 2) return { mood: "calm", intensity: 0 };
  const duel = role === "P" || role === "C" || role === "batter";
  return { mood: "focused", intensity: duel ? 0.55 + 0.4 * style : 0.35 };
};

/** Nearer than this, a person is holding the ball rather than watching it. */
const IN_HAND = 1.3;
const EYE_LEVEL = 1.6;
const PLATE: Vec3 = [HOME[0], 0.9, HOME[1]];
const MOUND: Vec3 = [RUBBER[0], EYE_LEVEL, RUBBER[1]];

const gazeOf = (
  script: PlayScript,
  track: ActorTrack,
  time: number,
  ball: Vec3 | null,
): Vec3 | null => {
  // Once it is over, eyes drop from the ball to wherever the player is heading.
  if (!ball || time > script.revealAt + 1.5) return null;
  const { at } = sampleRoot(track, time);
  if (Math.hypot(ball[0] - at[0], ball[2] - at[1]) > IN_HAND) return ball;
  if (track.role === "P") return PLATE;
  return track.role === "C" ? MOUND : null;
};

export interface Surroundings {
  /** Where `sampleBall` puts the ball at this time; it is the same for everyone. */
  ball: Vec3 | null;
  /** The play shown right before this one. */
  earlier: PlayScript | null;
}

export const faceFor = (
  script: PlayScript,
  track: ActorTrack,
  time: number,
  { ball, earlier }: Surroundings,
): FaceCue => ({
  ...moodOf(script, track, time, earlier),
  lookAt: gazeOf(script, track, time, ball),
  habit: mouthFor(script, track, time),
  time,
});
