import type { Announcer } from "@feat/broadcast/booth/types";

/**
 * A close pitch, as the two of them saw it and as the replay shows it. Every line is one sentence
 * that never changes, so that it takes one recording. The `{ifXxx}` marks say when it is true.
 */
export type Mood = "calm" | "amused" | "surprised" | "firm";
type Line = readonly [mood: Mood, template: string];

interface Lines {
  /** Before the pitch comes in again. */
  invite: Line[];
  /** What it looked like the first time, live or before the replay shows more. */
  thought: Line[];
  /** What the picture shows, when the umpire was right. */
  right: Line[];
  /** The same when the umpire was not. */
  missed: Line[];
  /** The picture proves the other one wrong as well. */
  bothWrong: Line[];
  /** Swinging at strike three, far off the plate. */
  chase: Line[];
  /** Answers. */
  ownUp: Line[];
  agree: Line[];
  /** For the pitch that ended the at-bat. */
  ending: Line[];
  chaseAnswer: Line[];
}

export const CLOSE_PITCH: Record<Announcer, Lines> = {
  play_by_play: {
    invite: [
      ["calm", "Let's see that again."],
      ["calm", "Here it is again."],
      ["calm", "Let's take another look."],
      ["calm", "Watch where this one crosses."],
      ["calm", "Let's slow that down."],
    ],
    thought: [
      ["firm", "{ifStrike}I had a strike."],
      ["calm", "{ifStrike}Looked good from here."],
      ["firm", "{ifBall}I had a ball."],
      ["calm", "{ifBall}That looked like a ball to me."],
      ["calm", "{ifUnsure}Could have gone either way."],
      ["amused", "{ifUnsure}I couldn't tell from here."],
    ],
    right: [
      ["calm", "{ifStrike}{ifSide}{ifNear}It caught the corner."],
      ["calm", "{ifStrike}{ifLow}{ifNear}Right at the knees."],
      ["calm", "{ifStrike}{ifHigh}{ifNear}That's the top of the zone."],
      ["calm", "{ifBall}{ifSide}{ifNear}Just off the plate."],
      ["calm", "{ifBall}{ifLow}{ifNear}Just a little low."],
      ["calm", "{ifBall}{ifHigh}{ifNear}Just a little high."],
      ["firm", "Good call."],
      ["firm", "The umpire had it."],
    ],
    missed: [
      ["calm", "The umpire missed that one."],
      ["surprised", "{ifBall}That should have been a ball."],
      ["surprised", "{ifStrike}That should have been a strike."],
    ],
    bothWrong: [],
    chase: [
      ["firm", "That was never a strike."],
      ["surprised", "{ifLow}That's down at the shins."],
      ["surprised", "{ifSide}That's well off the plate."],
      ["surprised", "{ifHigh}That's up out of the zone."],
    ],
    ownUp: [
      ["amused", "I had that one wrong."],
      ["amused", "Nobody tell my eye doctor."],
      ["amused", "{ifOtherRight}You had it and I didn't."],
      ["calm", "{ifMissed}I'd have missed it too."],
    ],
    agree: [
      ["calm", "{ifIWasRight}That's what I had."],
      ["calm", "That's a tough job down there."],
    ],
    ending: [["firm", "{ifStruckOut}{ifCalledRight}That's strike three all right."]],
    chaseAnswer: [
      ["calm", "Hard to lay off though."],
      ["amused", "It's easy from up here."],
    ],
  },
  color: {
    invite: [
      ["calm", "I want to see that again."],
      ["amused", "Let me look at that again."],
    ],
    thought: [
      ["calm", "{ifStrike}I thought that was there."],
      ["firm", "{ifStrike}I'd have called that a strike."],
      ["calm", "{ifStrike}That looked good to me."],
      ["firm", "{ifStrike}I had it in there."],
      ["calm", "{ifBall}I thought that missed."],
      ["firm", "{ifBall}I'd have called that a ball."],
      ["calm", "{ifBall}That looked off to me."],
      ["firm", "{ifBall}I had it missing."],
      ["calm", "{ifUnsure}That was too close for me."],
      ["amused", "{ifUnsure}I'd hate to call that one."],
      ["amused", "{ifUnsure}Ask me an easier one."],
    ],
    right: [
      ["firm", "That's the right call."],
      ["calm", "Can't argue with that."],
      ["surprised", "{ifVeryNear}That's as close as it gets."],
      ["calm", "{ifStrike}It's in there."],
      ["calm", "{ifBall}It never got to the zone."],
    ],
    missed: [
      ["calm", "That call got away."],
      ["calm", "That one slipped by the umpire."],
      ["calm", "The call was missed there."],
    ],
    bothWrong: [
      ["amused", "{ifCalledRight}The umpire beat us both."],
      ["surprised", "{ifMissed}That one fooled everybody."],
    ],
    chase: [
      ["firm", "Nobody can hit that one."],
      ["calm", "That was a ball all the way."],
    ],
    ownUp: [
      ["amused", "I had that wrong."],
      ["amused", "Shows what I know."],
      ["amused", "So much for my eyes."],
      ["amused", "Good thing nobody asked me."],
      ["amused", "That's why I sit up here."],
      ["amused", "{ifOtherRight}You win that one."],
      ["calm", "{ifMissed}I'd have missed it too."],
    ],
    agree: [
      ["calm", "{ifIWasRight}That's what I had."],
      ["amused", "{ifIWasRight}I'll take that one."],
      ["amused", "{ifIWasUnsure}I still couldn't tell you."],
      ["calm", "{ifMissed}Nobody gets them all."],
    ],
    ending: [
      ["firm", "{ifStruckOut}{ifCalledRight}You have to swing at that one."],
      ["calm", "{ifWalked}{ifCalledRight}That's a good eye."],
      ["calm", "{ifStruckOut}{ifMissed}Tough way to go down."],
      ["amused", "{ifWalked}{ifMissed}That's a lucky walk."],
    ],
    chaseAnswer: [
      ["calm", "It looked better coming in."],
      ["amused", "Everybody chases those."],
      ["amused", "I'd have swung at it too."],
      ["calm", "That one fools everybody."],
    ],
  },
};

/** A line without its marks. */
export const wordsOf = (template: string): string => template.replace(/\{\w+\}/g, "");

const sentences = (lines: Lines): { text: string; mood: Mood }[] =>
  Object.values(lines).flatMap((bank: Line[]) =>
    bank.map(([mood, template]) => ({ mood, text: wordsOf(template) })),
  );

/** Everything there is to record for close pitches, and how to say it. */
export const CLOSE_PITCH_SENTENCES: Record<Announcer, { text: string; mood: Mood }[]> = {
  play_by_play: sentences(CLOSE_PITCH.play_by_play),
  color: sentences(CLOSE_PITCH.color),
};
