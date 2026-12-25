export const CREW = { play_by_play: "Walt Brannigan", color: "Jim Calder" } as const;

export const WELCOME = [
  "Hello, everybody, and welcome to the ballpark. {awayFull} against {homeFull}. I'm Walt Brannigan, alongside Jim Calder.",
  "It is time for baseball. {awayFull} visiting {homeFull}. Walt Brannigan here with you, and Jim Calder is right beside me.",
  "Glad you could join us. We've got {awayFull} and {homeFull}, nine innings, and a good seat. I'm Walt Brannigan, with Jim Calder.",
  "{ifRecorded}Hello, everybody, and welcome to the ballpark. It's baseball in {homeCity}. I'm Walt Brannigan, alongside Jim Calder, and it is a beautiful day for baseball.",
  "{ifRecorded}Hello, everybody, and welcome to the ballpark. I'm Walt Brannigan, alongside Jim Calder, and it is a beautiful day for baseball.",
];
export const WELCOME_REPLY = [
  "Good to be here, Walt. I've got my scorecard, I've got my peanuts, I'm ready.",
  "Best seat in the house, Walt. Let's see some baseball.",
  "Thanks, Walt. Fresh chalk, clean uniforms. That won't last.",
];
export const STARTER = [
  "{pitcherFull} gets the ball for {field}.",
  "{pitcherFull} makes the start for {field}.",
  "On the mound for {field}, {pitcherFull}.",
];

/** First batter of a half-inning. */
export const LEADOFF = [
  "{batterFull} to lead off the {inning}.",
  "{batterFull} leads it off for {bat}.",
  "Leading off the {half} of the {inning}, {batterFull}.",
  "{batterFull} will start things for {bat}.",
  "{half} of the {inning}, and it'll be {batterFull} to begin.",
  "{ifRecorded}On to the {half} of the {inning}.",
  "{ifRecorded}Here we go, {half} of the {inning}.",
  "{ifRecorded}On to the {half} of the {inning}. Here's {batter}.",
  "{ifRecorded}On to the {half} of the {inning}. {batter} is next.",
  "{ifRecorded}Here we go, {half} of the {inning}. Here comes {batter}.",
];
export const LEADOFF_SCORED = [
  "{half} of the {inning}, {standing}. {batterFull} leads off.",
  "{standing}. {batterFull} to start the {inning} for {bat}.",
  "Here we go in the {half} of the {inning}. {standing}, and {batterFull} is up first.",
];

/** First trip of the day: introduce the hitter. */
export const INTRODUCE = [
  "It brings up the {position}, {batterFull}.",
  "Here's {batterFull}, the {position}.",
  "That'll bring up the {position}, {batterFull}.",
  "{batterFull} steps in for the first time today.",
  "First look at {batterFull}, the {position}.",
  "{batterFull} digs in.",
  "Here comes {batterFull}.",
  "{ifRecorded}Here's {batter}.",
  "{ifRecorded}{batter} is next.",
];
/** For the many names nobody has recorded. */
export const INTRODUCE_BY_POSITION = [
  "{ifRecorded}Here comes the {position}.",
  "{ifRecorded}That brings up the {position}.",
];
/** The same, when there is nobody on base and an out or two to mention. */
export const INTRODUCE_WITH_OUTS = [
  "{ifRecorded}{ifOuts}With {outs}, that brings up the {position}.",
];
/** Later trips, with what the hitter has done. */
export const RETURNING = [
  "{batter} is {line}.",
  "Here's {batter}, {line}.",
  "{batter} again, {line} today.",
  "That brings up {batterFull}, {line}.",
  "{batter} steps back in, {line}.",
  "Back to {batter}, who's {line}.",
  "{batterFull} is up. {line} so far.",
  "{line} today for {batter}.",
  "{batterFull}, {line}, digs back in.",
  "Up steps {batter}. {line} today.",
  "It's {batter}, {line}.",
];
/** Been up, but officially without an at-bat. */
export const WALKED_EARLIER = [
  "{ifWalkedOnly}{batter} walked the last time up.",
  "{ifWalkedOnly}Here's {batter}, who drew a walk earlier.",
  "{ifWalkedOnly}{batterFull} is back, after a walk.",
];
export const RETURNING_PLAIN = [
  "Here's {batter}.",
  "{batterFull}, stepping in.",
  "{batter} is next.",
  "Now it's {batter}.",
  "Up comes {batterFull}.",
  "{ifRecorded}Here comes {batter}.",
  "{batter} takes a last practice swing and steps in.",
];
/** Said before the hitter's name when there is traffic. */
export const TRAFFIC = [
  "{runners}, {outs}.",
  "{outs}, {runners}.",
  "{outs}, with {runners}.",
  "{outs}, and {runners}.",
  "{ifRecorded}Runner at {loneBase}, {outs}.",
];
export const EMPTY = ["{outs}.", "{outs}, nobody on.", "Bases empty, {outs}."];
export const RESET = [
  "{half} of the {inning}, {standing}.",
  "{standing}, in the {half} of the {inning}.",
  "We're in the {half} of the {inning}. {standing}.",
  "{standing}. {half} of the {inning}.",
];
