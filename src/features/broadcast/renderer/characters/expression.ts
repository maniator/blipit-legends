import type { FaceCue, Mood } from "@feat/broadcast/renderer/types";

import { mouthAt } from "./habits/mouth";
import { trait } from "./traits";

/** The shapes stored in every close-up head; `left` and `right` are the person's own. */
export const EXPRESSIONS = [
  "blink",
  "look_left",
  "look_right",
  "look_up",
  "look_down",
  "brow_down",
  "brow_up",
  "squint",
  "smile",
  "frown",
  "press",
  "open",
  "chew",
  "wince",
  "pucker",
  "puff",
] as const;
export type Expression = (typeof EXPRESSIONS)[number];
type Face = Partial<Record<Expression, number>>;

/** Each mood at full strength: just enough to read across a close-up, never a cartoon. */
const MOODS: Record<Mood, Face> = {
  calm: {},
  focused: { brow_down: 0.8, squint: 0.65, press: 0.45 },
  // The avatars' own smile only widens the mouth; the reverse of a frown lifts its corners. The lips
  // stay shut: every attempt at showing teeth looked pasted on.
  // An open mouth is a black hole, so even a shout barely parts them.
  happy: { smile: 0.8, frown: -1, squint: 0.6, brow_up: 0.1 },
  annoyed: { brow_down: 1.1, frown: 0.9, press: 0.5, squint: 0.35, wince: 0.4 },
  hurt: { wince: 0.95, squint: 0.9, brow_down: 0.8, press: 0.6, frown: 0.4 },
  tired: { open: 0.32, brow_up: 0.5, squint: 0.2 },
  shouting: { open: 0.16, smile: 0.9, frown: -1, brow_up: 0.25, squint: 0.6 },
};

/** Angle, in radians, at which an eye shape is fully used. */
const FULL_LOOK = 0.55;
/** Beyond this the head would have to turn, so the eyes give up and look ahead. */
const SIDEWAYS = 1.1;
const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

const EYELID_SECONDS = 0.17;
const BLINK_EVERY = 3.4;
/** 0 open … 1 shut. One blink falls somewhere in every few seconds, now and then a double one. */
export const blinkAt = (id: string, time: number): number => {
  const shifted = time + trait(id, "blink") * BLINK_EVERY;
  const slot = Math.floor(shifted / BLINK_EVERY);
  const into = shifted - slot * BLINK_EVERY;
  const start = 0.2 + trait(id, `blink:${slot}`) * (BLINK_EVERY - 1);
  const lid = (from: number) => {
    const k = (into - from) / EYELID_SECONDS;
    // Lids drop faster than they lift.
    return k <= 0 || k >= 1 ? 0 : k < 0.35 ? k / 0.35 : (1 - k) / 0.65;
  };
  const again = trait(id, `double:${slot}`) < 0.15 ? lid(start + 0.28) : 0;
  return Math.max(lid(start), again);
};

/** Slow, never-repeating drift between -1 and 1. */
const drift = (phase: number, time: number): number =>
  0.6 * Math.sin(time * 0.71 + phase * 40) + 0.4 * Math.sin(time * 1.63 + phase * 90);

/** Eyes never rest on one spot: they jump a little every second or so. */
const glance = (id: string, time: number): readonly [yaw: number, pitch: number] => {
  const slot = Math.floor(time / 1.3 + trait(id, "glance"));
  return [(trait(id, `yaw:${slot}`) - 0.5) * 0.14, (trait(id, `pitch:${slot}`) - 0.5) * 0.08];
};

/** The face before any easing. `gaze` is where the eyes should point, in radians from ahead. */
export const expressionAt = (
  id: string,
  { mood, intensity, time, habit }: Pick<FaceCue, "mood" | "intensity" | "time" | "habit">,
  gaze: readonly [yaw: number, pitch: number] | null,
): Record<Expression, number> => {
  const face = Object.fromEntries(EXPRESSIONS.map((name) => [name, 0])) as Record<
    Expression,
    number
  >;
  for (const [name, amount] of Object.entries(MOODS[mood]) as [Expression, number][]) {
    face[name] += amount * intensity;
  }
  const phase = trait(id, "drift");
  const brow = drift(phase, time);
  face.brow_up += Math.max(0, brow) * 0.14;
  face.brow_down += Math.max(0, -brow) * 0.12;
  const lips = drift(phase + 0.37, time);
  face.press += Math.max(0, lips) * 0.16;
  face.smile += Math.max(0, -lips) * 0.07;

  const mouth = habit && mouthAt(id, habit, { mood, intensity, time });
  if (mouth) {
    for (const name of ["open", "press", "smile", "frown"] as const) face[name] *= 1 - mouth.takes;
    for (const [name, amount] of Object.entries(mouth.shapes) as [Expression, number][])
      face[name] += amount;
  }
  if (mood === "tired") face.open += 0.12 * intensity * Math.sin(time * 3.6 + phase * 6);

  const seen = gaze && Math.abs(gaze[0]) < SIDEWAYS ? gaze : [0, 0];
  const [jumpX, jumpY] = glance(id, time);
  const yaw = clamp((seen[0] + jumpX) / FULL_LOOK, -1, 1);
  const pitch = clamp((seen[1] + jumpY) / FULL_LOOK, -1, 1);
  face.look_left = Math.max(0, yaw);
  face.look_right = Math.max(0, -yaw);
  face.look_up = Math.max(0, pitch);
  face.look_down = Math.max(0, -pitch);

  // Lids that already follow the eyes down have less left to close.
  face.blink = blinkAt(id, time) * (1 - 0.35 * face.look_down);
  return face;
};

/** A mouth that eased this slowly would mumble, and a bubble would deflate instead of popping. */
const QUICK: ReadonlySet<Expression> = new Set(["pucker", "puff", "press", "open", "chew"]);
const EYES: ReadonlySet<Expression> = new Set(["look_left", "look_right", "look_up", "look_down"]);

/** Eases a face from one cue to the next. A leap forward in time starts afresh. */
export class LivingFace {
  readonly values: Record<Expression, number>;
  private at: number | null = null;

  constructor(private readonly id: string) {
    this.values = expressionAt(id, { mood: "calm", intensity: 0, time: 0 }, null);
  }

  update(cue: FaceCue, gaze: readonly [yaw: number, pitch: number] | null): void {
    const target = expressionAt(this.id, cue, gaze);
    // Each play starts its own clock, and a face must not jump when the next one begins.
    const passed = this.at === null ? Infinity : cue.time < this.at ? 1 / 30 : cue.time - this.at;
    this.at = cue.time;
    const fresh = passed > 0.5;
    // Moods come and go slowly; only gum, seeds and words make the mouth quick.
    const busy = cue.mood !== "shouting" && Boolean(cue.habit?.act ?? cue.habit?.chewing);
    for (const name of EXPRESSIONS) {
      const rate = EYES.has(name) ? 30 : busy && QUICK.has(name) ? 22 : 5;
      const share = fresh || name === "blink" ? 1 : 1 - Math.exp(-passed * rate);
      this.values[name] += (target[name] - this.values[name]) * share;
    }
  }
}
