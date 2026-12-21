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
];
export const DUE_UP = [
  "Due up for {next}: {due}.",
  "Coming up for {next}, {due}.",
  "It'll be {due} for {next}.",
];
export const BREAK_COLOR = [
  "Time to stretch the legs and find somebody with a pretzel.",
  "I like the pace of this one, Walt.",
  "That grounds crew does beautiful work, by the way.",
  "You can smell the onions from up here. I'm not strong enough for this job.",
  "I've got a mustard situation on my scorecard, Walt. Carry on.",
  "Nothing sounds like a ballpark between innings.",
  "I'd be lying if I said I wasn't watching the fellow with the ice cream.",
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
];
export const PINCH_HITTER_COLOR = [
  "That's a hard job, Walt. You sit for hours, and then you get one chance.",
  "Coming in cold off the bench. I'd be swinging early.",
  "Fresh legs, fresh eyes. {pitcher} hasn't seen this bat today.",
];
export const SHIFT_ON = [
  "The defense is on the move. {field} {field:are} putting on the shift.",
  "{field} shift{field:s} the defense for {batter}.",
  "Watch the fielders. {field} {field:are} shading over.",
];
export const SHIFT_OFF = [
  "{field} go{field:es} back to a normal alignment.",
  "And the shift comes off.",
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
];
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
