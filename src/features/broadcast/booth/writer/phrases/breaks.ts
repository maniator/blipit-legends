export const HALF_RUNS = [
  "{runsWord} across for {bat}, on {hitsWord}.",
  "{bat} put{bat:s} up {runsWord} in the {inning}.",
  "{runsWord} on {hitsWord} for {bat} in the {inning}.",
];
export const HALF_EMPTY = [
  "Nothing across for {bat}.",
  "No runs for {bat} in the {inning}.",
  "{bat} {bat:are} held off the board in the {inning}.",
];
export const HALF_IN_ORDER = [
  "Three up, three down.",
  "One, two, three go {bat}.",
  "{pitcher} sets them down in order.",
];
export const LINE_AT_BREAK = [
  "We're at the {point} of the {inning}. {standing}.",
  "At the {point} of the {inning}, {standing}.",
  "That's the {point} of the {inning}. {standing}.",
  "{point} of the {inning}, {standing}.",
  "{ifRecorded}And that's the {point} of the {inning}. {leaders} lead it. {score}.",
  "{ifRecorded}{leaders} lead it. {score}.",
];
/** For scores nobody has recorded, and for ties. The first bank that fits is used. */
export const LEADER_AT_BREAK = [
  "{ifRecorded}And that's the {point} of the {inning}. {leaders} lead it.",
  "{ifRecorded}{leaders} lead it.",
];
export const POINT_AT_BREAK = ["{ifRecorded}And that's the {point} of the {inning}."];
export const DUE_UP = [
  "{ifRecorded}{ifPlural}{next} are coming to bat. Here's {firstUp}.",
  "{ifRecorded}{ifPlural}{next} are coming to bat. {firstUp} is next.",
  "{ifRecorded}{ifPlural}{next} are coming to bat. Here comes {firstUp}.",
  "{ifRecorded}{ifPlural}{next} are coming to bat.",
  "{ifRecorded}Here's {firstUp}.",
  "{ifRecorded}{firstUp} is next.",
  "{ifRecorded}Here comes {firstUp}.",
  "Due up for {next}: {due}.",
  "Coming up for {next}, {due}.",
  "It'll be {due} for {next}.",
];
export const STRETCH = [
  "Everybody up. It's time for the seventh-inning stretch.",
  "On your feet, everybody. The seventh-inning stretch.",
];
export const STRETCH_REPLY = [
  "My favorite part of the day, Walt. And no, you don't want to hear me sing.",
  "I'll hum it, Walt. That's my final offer.",
  "Up you get, Walt. Doctor's orders.",
];
export const PITCHING_CHANGE = [
  "There's a change on the mound. {inFull} takes over for {out}.",
  "And that's all for {out}. {inFull} comes on to pitch for {team}.",
  "{team} go{team:es} to the bullpen. It'll be {inFull}.",
  "Here comes the call to the pen. {inFull} replaces {out}.",
  "{ifRecorded}There's a change on the mound. Here comes the new pitcher.",
  "{ifRecorded}And they're going to the bullpen.",
  "{inFull} is in to pitch.",
  "{inShort} is in to pitch.",
  "{ifUnnamed}{team} go{team:es} to the bullpen for a new pitcher.",
  "{ifUnnamed}There's a new pitcher coming in.",
  "{ifUnnamed}A new pitcher.",
];
export const PITCHER_EXIT = [
  "{out} leaves after {thrown} pitches.",
  "{thrown} pitches for {out}, with {ks}.",
  "{out} gave them {thrown} pitches and {ks}.",
];
export const PITCHING_CHANGE_COLOR = [
  "Fresh arm, different look. That's the idea.",
  "The first pitch is a big one here. You want to get ahead.",
  "Nobody likes giving up the ball, but it's the right time to make a move.",
];
export const PINCH_HITTER = [
  "We've got a pinch-hitter. {inFull} will bat for {out}.",
  "{team} go{team:es} to the bench. {inFull}, batting for {out}.",
  "{out} is being called back. {inFull} will hit.",
  "{ifRecorded}We've got a pinch-hitter coming up.",
  "{inFull} will pinch-hit.",
  "{inShort} will pinch-hit.",
  "It's {inFull} off the bench.",
  "{ifUnnamed}{team} go{team:es} to the bench for a pinch-hitter.",
  "{ifUnnamed}We've got a pinch-hitter.",
];
export const PINCH_HITTER_COLOR = [
  "That's a hard job, Walt. You sit for hours, and then you get one chance.",
  "Coming in cold off the bench. I'd be swinging early.",
  "Fresh legs, fresh eyes. {pitcher} hasn't seen this bat today.",
];
export const PINCH_RUNNER = [
  "We've got a pinch-runner. {inFull} will run for {out} at {atBase}.",
  "{team} go{team:es} to the bench. {inFull}, running for {out} at {atBase}.",
  "{ifFaster}{team} want{team:s} more speed at {atBase}. {inFull} will run for {out}.",
  "{out} is coming out of the game. {inFull} will run.",
  "{inFull} will pinch-run at {atBase}.",
  "{inShort} will pinch-run.",
  "{ifUnnamed}{team} go{team:es} to the bench for a pinch-runner at {atBase}.",
  "{ifRecorded}There's a pinch-runner at {atBase}.",
  "{ifRecorded}{ifFaster}We've got a pinch-runner. They want more speed at {atBase}.",
  "We've got a pinch-runner.",
];
/** Any bench player may be sent in, so only the first two speak of speed. */
export const PINCH_RUNNER_COLOR = [
  "{ifFaster}That's speed, Walt. It can be the difference between out at the plate and a run.",
  "{ifFaster}You don't make that move to stand still. {pitcher} has to keep an eye on that runner now.",
  "{ifRecorded}{ifFaster}You don't make that move to stand still.",
  "Once you come out, you're out. That's a move you only get to make once.",
  "{ifLate}That's a cold start, Walt. You sit all game, and then you have to be ready to run.",
];
export const SHIFT_ON = [
  "The defense is on the move. {field} {field:are} putting on the shift.",
  "{field} shift{field:s} the defense for {batter}.",
  "Watch the fielders. {field} {field:are} shading over.",
  "The shift is on.",
];
export const SHIFT_OFF = [
  "{field} go{field:es} back to a normal alignment.",
  "And the shift comes off.",
  "The shift is off.",
];
export const SHIFT_COLOR = [
  "They're playing the percentages.",
  "That's a lot of open grass if {batter} can find it.",
];
/** A manager is thinking. Nothing here presumes the answer. */
export const DECISION: Record<string, string[]> = {
  steal: ["{runners}, and you wonder if {bat} might run here."],
  bunt: ["Would you bunt here, Josie? {bat} {bat:have} to be thinking about it."],
  count30: ["Three and oh. Does {batter} get the green light?"],
  count02: ["Oh and two. {batter} just has to protect the plate now."],
  ibb: ["First base is open. {field} may not want any part of {batter}."],
  ibb_or_steal: ["There's a lot for both dugouts to think about here."],
  pinch_hitter: ["There's some activity in the dugout. {bat} may go to the bench."],
  defensive_shift: ["{field} {field:are} talking over how to play {batter}."],
};
export const DECISION_REPLY = [
  "I'm glad it's their call and not mine.",
  "The book says one thing. My stomach says another.",
  "This is why they get the big office.",
];
export const FINAL = [
  "The final score: {winnerBare} {hi}, {loserBare} {lo}.",
  "Your final from the ballpark: {winnerBare} {hi}, {loserBare} {lo}.",
  "{ifRecorded}{winner} win it! {hi} to {lo}.",
  "{ifRecorded}And that is your final from the ballpark. {winner} win it! {hi} to {lo}.",
];
/** For scores or teams nobody has recorded. The first bank that fits is used. */
export const FINAL_WINNER = [
  "{ifRecorded}{winner} win it!",
  "{ifRecorded}And that is your final from the ballpark. {winner} win it!",
];
export const FINAL_SCORE = [
  "{ifRecorded}Your final score: {hi} to {lo}.",
  "{ifRecorded}And that is your final from the ballpark. {hi} to {lo}.",
];
export const FINAL_PLAIN = ["{ifRecorded}And that is your final from the ballpark."];
export const FINAL_EXTRA = [
  "It took {innings} innings, but {winner} win{winner:s} it, {hi} to {lo}.",
];
export const STAR = [
  "I'll tell you who I'm giving the game ball to. {star}, {starLine}.",
  "{star} was the story for me. {starLine}.",
];
export const STAR_PITCHER = [
  "How about {star} on the mound? {starLine}.",
  "Give {star} the game ball. {starLine}.",
];
export const COMEBACK_FINAL = [
  "And {winner} trailed by {deficit} in this one. You just never know.",
];
export const SIGN_OFF = [
  "For Josie Calder, I'm Walt Brannigan. So long, everybody.",
  "That's all from the ballpark. For Josie Calder, this is Walt Brannigan. Thanks for spending it with us.",
];
