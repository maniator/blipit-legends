import type { BattedResult } from "@feat/gameplay/context/playEvents";

/**
 * Calls made once the outcome is on the screen: the runners are in, so nothing here may still be
 * about to happen. Words that point at a place run on without a comma. A comma there made the
 * recorded voice stop in the middle of the sentence.
 */
export const RESULT: Record<BattedResult, string[]> = {
  single: [
    "Base hit!",
    "That's a base hit for {batter}.",
    "{ifGround}Through for a single.",
    "{batter} is aboard with a single.",
    "{ifAir}Drops in for a base hit!",
    "A single for {batter}.",
    "{batter} finds some grass. Base hit.",
    "Clean single {toward}.",
    "Base hit {toward}!",
    "{batter} singles {toward}.",
    "{ifAir}{ifRecorded}That one drops for a hit.",
    "{ifRecorded}A single.",
    "{ifRecorded}{batter} is on with a base hit.",
    "{ifRecorded}Base hit! {batter} is aboard.",
  ],
  double: [
    "{batter} is into second with a double!",
    "Extra bases. {batter} pulls in at second.",
    "A two-base hit for {batter}!",
    "Double for {batter}!",
    "{ifGap}Into the gap, and {batter} has a stand-up double!",
    "{batter} doubles {toward}!",
    "{ifRecorded}That'll be a double!",
    "{ifRecorded}Extra bases! A stand-up double!",
    "A double!",
  ],
  triple: [
    "{batter} is in there at third with a triple!",
    "Three bases! {batter} has a triple!",
    "{batter} makes it all the way to third! A triple!",
    "{batter} slides into third! A triple!",
    "{ifRecorded}All the way to third! A triple!",
    "It's a triple!",
  ],
  homerun: [
    "And that ball is gone! Home run, {batter}!",
    "It's out of here! {batter} with a home run!",
    "Way back, and over the wall! {batter} has gone deep!",
    "Gone! {batter} hits it out {toward}!",
    "That's over the fence! A home run for {batter}!",
    "Deep, and gone! {batter} has left the yard!",
    "That ball is not coming back! Home run, {batter}!",
    "{ifRecorded}And that ball is gone! A home run!",
    "{ifRecorded}It's out of here! Home run!",
    "{ifRecorded}It's out of here! Home run, {batter}!",
    "{ifRecorded}Way back, and over the wall! Home run, {batter}!",
    "{ifRecorded}That ball is not coming back! Home run!",
    "{ifRecorded}Way back, and over the wall! Home run!",
    "{ifRecorded}Everybody up! It's gone! A home run!",
    "{ifRecorded}Gone! It's a home run!",
  ],
  ground_out: [
    "Over to first, in time. {outNumber}.",
    "The throw gets {batter} at first.",
    "Scooped up, thrown across, and {batter} is out.",
    "Routine play. {outNumber}.",
    "{fielder} handles it, and throws out {batter}.",
    "{fielder} has it, over to first, {outNumber}.",
    "And {batter} is thrown out. {outNumber}.",
    "Picked, thrown, got it. {outNumber}.",
    "{fielder} to first, in plenty of time.",
    "{ifRecorded}Over to first, in time.",
    "{ifRecorded}Out at first.",
    "{ifRecorded}Over to first, in time. {batter} is retired.",
    "{ifRecorded}Routine play.",
  ],
  fielders_choice: [
    "{ifNoRuns}They get the lead runner. {batter} reaches on the fielder's choice.",
    "Force play. {batter} is safe at first.",
    "{fielder} goes for the force, and gets it. {batter} is on.",
    "They'll take the out on the bases. {batter} is aboard.",
    "{ifRecorded}{ifNoRuns}They get the lead runner. Everybody else is safe.",
    "{ifRecorded}They got the runner. Everybody else is safe.",
    "{ifRecorded}They got the runner. {batter} is aboard.",
  ],
  reached_on_error: [
    "{fielder} can't make the play! {batter} is safe on the error.",
    "That one gets away, and {batter} is aboard on an error.",
    "An error! {batter} is standing on first.",
    "They'll charge an error there. {batter} reaches.",
    "{ifRecorded}That one gets away! Safe on the error.",
    "{ifRecorded}They can't make the play! That's an error.",
    "{ifRecorded}An error, and the batter is safe at first!",
  ],
  double_play: [
    "To second for one, back to first, double play!",
    "There's one, and there's two! Double play!",
    "They turn two!",
    "{fielder} starts it, and they turn it! Double play!",
    "Two for the price of one! {batter} is doubled up.",
  ],
  fly_out: [
    "Caught. {outNumber}.",
    "{fielder} is under it, and makes the catch.",
    "And it's put away for the out.",
    "{fielder} has a bead on it, and that's {outNumber}.",
    "The catch is made. {outNumber}.",
    "{batter} is retired on the fly ball.",
    "Squeezed for the out. {outNumber}.",
    "{fielder} hauls it in.",
    "{ifRecorded}{batter} is retired.",
    "{ifRecorded}The catch is made. {batter} is retired.",
  ],
  sacrifice_fly: [
    "Caught, and {scorer} tags and scores!",
    "Deep enough! {scorer} tags and scores.",
    "The catch is made, {scorer} comes home, and it's a sacrifice fly for {batter}.",
    "It's caught, but it brings in a run. A sacrifice fly.",
    "{ifRecorded}It's caught, but it brings in a run.",
    "{ifRecorded}The catch is made. It's a sacrifice fly.",
  ],
  pop_out: [
    "And it's caught. {outNumber}.",
    "{fielder} squeezes it. {outNumber}.",
    "Popped out. {outNumber}.",
    "{fielder} calls everybody off, and makes the play.",
    "Harmless. {batter} pops out.",
    "Easy out. {batter} got under it.",
    "{ifRecorded}And it's caught.",
    "{ifRecorded}{batter} is retired.",
    "{ifRecorded}And it's caught. {batter} is retired.",
    "{ifRecorded}Popped out.",
  ],
  line_out: [
    "Caught! Right at somebody.",
    "Lined out! {batter} hit that well, and has nothing to show for it.",
    "Snagged! {batter} is robbed.",
    "{fielder} grabs it on a line! {outNumber}.",
    "Right into the glove. {outNumber}.",
    "{fielder} was right there. {batter} is out.",
    "{ifRecorded}Lined out!",
    "{ifRecorded}Right into the glove.",
  ],
  sacrifice_bunt: [
    "They take the out at first, and the bunt does its job.",
    "The sacrifice is good. {outNumber}.",
    "{batter} moves the runner along. {outNumber}.",
    "{ifRecorded}They get the out at first. The bunt did its job.",
  ],
  bunt_out: [
    "And the bunt doesn't work. {outNumber}.",
    "They're on it, and {batter} is out.",
    "Pounced on. {batter} is retired.",
    "{ifRecorded}And the bunt doesn't work.",
    "{ifRecorded}{outNumber}.",
  ],
};
export const LAST_OUT = {
  retired: [
    "And the side is retired.",
    "That'll do it for the inning.",
    "Three out.",
    "And that ends the inning.",
    "Side retired.",
  ],
  stranded: [
    "{bat} leave{bat:s} {left} aboard.",
    "And {left} left on for {bat}.",
    "That strands {left}.",
  ],
};
export const GRAND_SLAM = [
  "It's a grand slam! {batter} clears the bases, and then some!",
  "Gone! Grand slam! {batter} with one swing brings home four!",
  "{ifRecorded}It's gone! It's a grand slam! Four runs, on one swing!",
];
export const WALK_OFF_HOMER = [
  "Gone! It is over! {batter} ends it with one swing! {home} win{home:s}!",
  "That ball is out of here, and so are we! A walk-off home run for {batter}! {home} win{home:s} it!",
  "{ifRecorded}Gone! It is over! A walk-off home run! What a finish!",
  "{ifRecorded}Here comes the winning run! They win it! They win it in the last at-bat!",
];
export const WALK_OFF = [
  "The winning run is in! {home} win{home:s} it! A walk-off for {batter}!",
  "They're coming out of the dugout! {home} walk{home:s} it off!",
  "That's the ball game! {batter} has won it for {home}!",
  "{ifRecorded}The winning run is in! And that's the ball game!",
  "{ifRecorded}And that's the ball game! They win it in the last at-bat!",
];
export const FINAL_OUT = [
  "And that's the ball game! {winner} win{winner:s} it!",
  "It's over! {winner} win{winner:s}!",
  "That is your final out! {winner} take{winner:s} the win.",
  "{ifRecorded}And that's the ball game! It's all over!",
];
export const SCORING = {
  one: ["{scorer} scores.", "In comes {scorer}.", "That'll bring in {scorer}.", "A run is in."],
  many: [
    "{scorers} score.",
    "In come {scorers}.",
    "{runs} runs are in.",
    "That brings home {runs}.",
    "{ifRecorded}It's good for {runs}.",
  ],
};
/** The play and the run in one breath, when the next pitch is close. */
export const RUN_IN_ONE: Partial<Record<BattedResult, string>> = {
  single: "Base hit",
  double: "A double",
  triple: "A triple",
  ground_out: "Out at first",
  fielders_choice: "One out on the bases",
  reached_on_error: "Safe on the error",
  double_play: "Double play",
  fly_out: "Caught",
  line_out: "Caught",
  pop_out: "Caught",
  sacrifice_bunt: "The bunt works",
  bunt_out: "Out on the bunt",
};
export const RUN_IN_ONE_TAIL = {
  one: ["{play}, and a run scores!", "{play}, and a run is in!"],
  many: ["{play}, and {runs} score!", "{play}, and {runs} runs are in!"],
};
export const HOMER_SIZE = {
  one: ["A solo shot.", "Nobody on, so it counts for one."],
  many: ["That's a {runs}-run homer.", "It's good for {runs}.", "A {runs}-run shot."],
};
export const SWING_OF_SCORE = {
  tied: ["And we are tied at {tiedAt}!", "All even, {tiedAt} to {tiedAt}!", "That ties it up!"],
  ahead: [
    "{bat} {bat:have} the lead, {score}!",
    "{bat} go{bat:es} in front, {score}!",
    "And {bat} lead{bat:s} it, {score}!",
    "{ifRecorded}And that gives them the lead!",
    "{ifRecorded}And that gives them the lead! {score}.",
    "{ifRecorded}{bat} lead it! {score}.",
  ],
  first: [
    "{bat} {bat:are} on the board first.",
    "{bat} strike{bat:s} first.",
    "{ifRecorded}And we have our first run of the game.",
  ],
  plain: [
    "It's {score}.",
    "{standing}.",
    "That makes it {score}.",
    "{ifRecorded}{score}.",
    "Now it's {score}.",
  ],
};
export const STEAL = {
  go: ["There goes the runner!", "The runner's going!", "Runner on the move!"],
  safe: [
    "Safe! {runner} steals {base}!",
    "Not in time! {runner} has {base}.",
    "{runner} slides in safely. A stolen base.",
    "{runner} got a great jump, and takes {base}.",
    "{ifRecorded}Safe! That's a stolen base!",
    "{ifRecorded}Not in time! That's a stolen base!",
  ],
  out: [
    "They got the runner! {runner} is out at {base}!",
    "Out! {runner} is cut down stealing.",
    "The throw is there, and {runner} is caught stealing. {outNumber}.",
    "{ifHome}Out at the plate! {runner} is tagged out trying to score.",
    "{ifHome}They get him at home!",
    "{ifRecorded}They got the runner! Out at the bag!",
    "{ifRecorded}They got the runner!",
    "{ifRecorded}Out at the bag!",
    "{ifHome}{ifRecorded}Out at the plate!",
    "{ifHome}{ifRecorded}They get him at home!",
    "{ifHome}{ifRecorded}Out at home!",
  ],
};
