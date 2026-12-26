/**
 * The outs of a ground ball, called as they are made. Each is one short burst: the next one can be
 * a second and a third away.
 */

/** Just as true when nobody else is out. Nothing here may sound like the end of the play. */
export const FIRST_OUT = [
  "{ifSecond}One!",
  "{ifSecond}That's one!",
  "{ifSecond}Got the first one!",
  "{ifSecond}Out at second!",
  "{ifSecond}There's one!",
  "They got the runner!",
  "{ifBag}Out at the bag!",
];

/** By number only from second to first. */
export const SECOND_OUT = [
  "{ifTurn}Two!",
  "{ifTurn}And two!",
  "{ifTurn}And that's two!",
  "{ifTurn}They got them both!",
  "{ifTurn}And there's the other one!",
  "Double play!",
  "They turn two!",
];

/** One sentence once both are out, unless "double play" has been said. */
export const TURNED = [
  "{ifTurn}And that's a double play!",
  "{ifTurn}{ifGround}One ground ball, two outs.",
  "{ifTurn}That's how you turn a double play.",
  "{ifRecorded}Double play!",
];

/** The hitter is safe, so the first out was the only one. */
export const ONLY_ONE = [
  "{ifThrow}Safe at first!",
  "{ifThrow}Not in time for two!",
  "{ifThrow}One is all they get!",
  "Everybody else is safe.",
  "{batter} is aboard.",
];
