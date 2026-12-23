import type { PitchType } from "@feat/gameplay/constants/pitchTypes";

export const PITCH_WORDS: Record<PitchType, string[]> = {
  fastball: ["fastball", "heater", "four-seamer"],
  sinker: ["sinker", "two-seamer"],
  cutter: ["cutter", "cut fastball"],
  curveball: ["curveball", "curve", "breaking ball"],
  slider: ["slider", "breaking ball"],
  changeup: ["changeup", "off-speed pitch", "change"],
  splitter: ["splitter", "split-finger"],
};

/** Television: mostly let the picture work. */
export const WINDUP_TV = [
  "{pitcher} is ready.",
  "{countDash}.",
  "{countDash} to {batter}.",
  "The {countDash} pitch.",
  "Here's the {countDash}.",
];
export const WINDUP_RADIO = [
  "{pitcher} sets, and the {countDash} pitch.",
  "{pitcher} looks in for the sign. Here's the {countDash}.",
  "Now the windup, and the {countDash} pitch to {batter}.",
  "{pitcher} deals.",
  "{pitcher} rocks and fires.",
  "{pitcher} nods, and here it comes.",
  "{countDash} on {batter}. Here's the pitch.",
  "The {countDash} delivery.",
  "{batter} waits. {pitcher} comes home with it.",
  "Here comes the {countDash}.",
  "{pitcher} is set. The pitch.",
];
export const FIRST_PITCH_RADIO = [
  "{pitcher} into the motion, and the first pitch to {batter}.",
  "The first pitch to {batter}.",
  "{pitcher} starts {batter} off.",
];

export const BALL = [
  "Ball {ballNumber}.",
  "Misses. {count}.",
  "No, says the umpire. {count}.",
  "{batter} lets it go by. {count}.",
  "Took it for a ball. {count}.",
  "{ifLow}Low, {count}.",
  "{ifOutside}Misses outside. {count}.",
  "Just misses. {count}.",
  "{pitch} misses. {count}.",
  "{ifInside}Inside, {count}.",
  "Didn't get the call. {count}.",
  "{batter} lays off. {count}.",
  "{ifHigh}Too high with the {pitch}. {count}.",
  "{ifDirt}{pitch} in the dirt, {count}.",
  "Good take by {batter}. {count}.",
  "{batter} wasn't fooled by the {pitch}. {count}.",
];
export const BALL_RADIO = [
  "{ifOutside}{pitch}, off the outside corner, and it's {count}.",
  "{ifHigh}That one misses up high with the {pitch}. {count} now to {batter}.",
  "{ifOutside}Takes the {pitch} just outside. The count goes to {count}.",
  "{ifLow}{batter} watches a {pitch} drop below the knees. {count}.",
];
export const CALLED = [
  "Strike {strikeNumber} called.",
  "{pitch} for a strike. {count}.",
  "{ifCorner}Got the corner. {count}.",
  "{batter} takes a strike. {count}.",
  "{ifMiddle}Right down the middle. {count}.",
  "Drops the {pitch} in there. {count}.",
  "{ifOutside}On the outside corner, {count}.",
  "Called strike. {count}.",
  "Watched it go by, strike. {count}.",
  "In there. {count}.",
  "Good {pitch}, called a strike. {count}.",
  "{ifLow}At the knees. {count}.",
];
export const CALLED_RADIO = [
  "{ifInside}{pitch} on the inside corner, strike called. {count} to {batter}.",
  "In there with a {pitch}, and the count is {count}.",
  "{batter} takes a {pitch} for a strike. {count}.",
];
export const WHIFF = [
  "Swing and a miss. {count}.",
  "Missed it. {count}.",
  "Nothing but air. {count}.",
  "{batter} swings through the {pitch}. {count}.",
  "{batter} came up empty. {count}.",
  "Chased the {pitch}. {count}.",
  "Swung right through it. {count}.",
  "Big swing, nothing there. {count}.",
  "Fooled on the {pitch}. {count}.",
  "Couldn't catch up to it. {count}.",
  "{ifLow}Swings over the {pitch}. {count}.",
];
export const WHIFF_RADIO = [
  "{batter} swings and misses at a {pitch}. The count is {count}.",
  "{pitch}, and {batter} waves right through it. {count}.",
];
export const FOUL = [
  "Fouled away.",
  "Foul ball. {count}.",
  "Fouls it away. {count}.",
  "{batter} gets a piece, foul.",
  "Foul. {count}.",
  "Sent foul, {count}.",
  "Off the bat, and foul.",
  "{ifSame}Got a piece of it. Still {count}.",
  "Fouled off. {count}.",
  "{ifSame}{batter} spoils it. {count}.",
  "{ifSame}Just stayed alive on the {pitch}.",
  "Out of play. {count}.",
];
export const FOUL_RADIO = [
  "Fouled away. {count} the count.",
  "{ifSame}{batter} fights off the {pitch}. It's still {count}.",
  "Foul ball, out of play. {count} on {batter}.",
];
export const FULL_COUNT = [
  "And the count goes full.",
  "Three and two.",
  "That fills the count.",
  "Full count to {batter}.",
  "Now it's three and two on {batter}.",
];

/** Each last name was recorded in one of these ways. */
const STRIKEOUT_BY_NAME = [
  "{ifRecorded}{batter} goes down on strikes.",
  "{ifRecorded}{batter} strikes out.",
  "{ifRecorded}{batter} is out on strikes.",
];
export const STRIKEOUT_SWINGING = [
  ...STRIKEOUT_BY_NAME,
  "Swing and a miss, strike three!",
  "Struck out swinging!",
  "Got {batter} swinging. {outNumber}.",
  "Strike three! {batter} goes down on the {pitch}.",
  "{pitcher} blows it by for strike three.",
  "Down goes {batter}, on a nasty {pitch}.",
  "Swings through the {pitch}, and {batter} is gone.",
  "{pitcher} puts {batter} away. {outNumber}.",
  "{ifRecorded}Swing and a miss! Strike three!",
  "{ifRecorded}Swing and a miss! {batter} strikes out.",
];
export const STRIKEOUT_LOOKING = [
  ...STRIKEOUT_BY_NAME,
  "Strike three called!",
  "Caught looking! {outNumber}.",
  "Rung up! {batter} just stood and watched it.",
  "Frozen by the {pitch}. Strike three.",
  "Called strike three, and {batter} can't believe it.",
  "{ifCorner}{pitcher} paints the corner, and {batter} is out on strikes.",
  "Took it for strike three. {outNumber}.",
  "{ifRecorded}Strike three called! Didn't like it, but that's strike three.",
  "{ifRecorded}Caught looking!",
  "{ifRecorded}Took it for strike three.",
];
export const STRIKEOUT_BUNT = ["Strike three, and {batter} is out of there."];
export const WALK = [
  "Ball four. {batter} is aboard.",
  "Ball four, and {batter} takes first.",
  "Lost {batter}. That's a walk.",
  "{ifLow}Low, ball four. {batter} trots down to first.",
  "A walk to {batter}.",
  "{batter} works the walk.",
  "{ifOutside}Outside, and {batter} has a free pass.",
  "{ifRecorded}Ball four. That's a walk.",
  "{ifRecorded}{ifEmpty}Ball four, and there's a runner at first.",
];
export const WALK_FORCES_RUN = [
  "Ball four, and that forces in a run!",
  "{pitcher} has walked in a run!",
  "Bases loaded walk! {scorer} comes in to score.",
];
export const HIT_BATTER = [
  "That one got {batter}. Take your base.",
  "{batter} is hit by the pitch, and heads to first.",
  "Hit by the pitch. {batter} is aboard.",
  "{pitcher} plunks {batter} with the {pitch}.",
  "{ifInside}Way inside, and it catches {batter}.",
  "{ifRecorded}That one got him. Take your base.",
  "{ifRecorded}Hit by the pitch.",
];
export const HIT_BATTER_FORCES_RUN = [
  "Hit by the pitch, and that forces in a run!",
  "{pitcher} hits {batter} with the bases loaded! {scorer} comes in to score.",
];
export const INTENTIONAL_WALK = [
  "They'll put {batter} on intentionally.",
  "Four fingers from the dugout. {batter} is given first base.",
  "{field} {field:have} seen enough of {batter}. That's an intentional walk.",
  "No pitch to hit for {batter}. {field} will take their chances with the next one.",
  "{ifRecorded}Four fingers from the dugout. That's an intentional walk.",
];

/**
 * What some of these say about where the pitch was. Where the booth knows, they are left out when
 * that is not so.
 */
export const CLAIMS: Record<string, "missed" | "justMissed" | "wanted" | "inThere" | "chased"> = {
  "Misses. {count}.": "missed",
  "{pitch} misses. {count}.": "missed",
  "{batter} lays off. {count}.": "missed",
  "Good take by {batter}. {count}.": "missed",
  "{batter} wasn't fooled by the {pitch}. {count}.": "missed",
  "Just misses. {count}.": "justMissed",
  "Didn't get the call. {count}.": "wanted",
  "Drops the {pitch} in there. {count}.": "inThere",
  "In there. {count}.": "inThere",
  "Good {pitch}, called a strike. {count}.": "inThere",
  "In there with a {pitch}, and the count is {count}.": "inThere",
  "Chased the {pitch}. {count}.": "chased",
};
