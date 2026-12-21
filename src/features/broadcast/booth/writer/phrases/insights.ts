/** Situational analysis. Each key is offered only when `insights.ts` has checked it is true. */
export const INSIGHT = {
  power: [
    "There's real thump in this bat, Walt. You can't leave one over the plate.",
    "{batter} can change the score with one swing. Be careful in here.",
    "This is the power in that lineup. {pitcher} will want to work the edges.",
  ],
  contact: [
    "{batter} puts the ball in play. You're not going to get many easy strikes.",
    "A tough one to strike out, {batter}. Good hands, short swing.",
  ],
  speedBat: [
    "{batter} can fly. Anything on the ground to the left side, you'd better hurry.",
    "Watch {batter} out of the box. There's a lot of speed there.",
  ],
  speedRunner: [
    "{runner} can really run, Walt. {pitcher} knows it, too.",
    "Keep an eye on {runner}. There are fast legs over there.",
  ],
  velocity: [
    "{pitcher} brings some heat. You've got to be ready early.",
    "That's a live arm, Walt. Hitters don't have much time to think.",
  ],
  control: [
    "{pitcher} lives on the corners. That's the whole game plan.",
    "What I like about {pitcher} is the command. The mitt hardly moves.",
  ],
  movement: ["Nothing {pitcher} throws is straight. That's a hard thing to square up."],
  sameSide: [
    "{sideWord} on {sideWord}. You have to stay in there, and that's easier said than done.",
    "The {sideWord}-{sideWord} matchup. {pitcher} will take that.",
    "{sideWord} against {sideWord} here. That's supposed to favor the pitcher.",
    "Same-side matchup, and that breaking ball starts right at your hip.",
  ],
  platoon: [
    "{batter} gets the platoon edge here, seeing the ball better from that side.",
    "You'd rather be the hitter in this matchup, with the ball coming in toward you.",
  ],
  pitchCount: [
    "That's {pitches} pitches now for {pitcher}.",
    "{pitcher} is up to {pitches} pitches.",
    "{pitches} pitches on the arm for {pitcher}, if you're counting. And I am.",
  ],
  pitchCountHigh: [
    "{pitcher} is at {pitches} pitches. You have to start thinking about the bullpen.",
    "{pitches} pitches. That's a heavy workload for {pitcher}.",
  ],
  strikeouts: [
    "{pitcher} has {strikeouts} strikeouts already.",
    "{strikeouts} strikeouts for {pitcher}. That's an outing.",
  ],
  hitless: [
    "{bat} {bat:are} still looking for a first hit, by the way.",
    "Take a look at the hit column for {bat}, Walt. There's nothing in it.",
  ],
  hitlessDeep: [
    "I'll just say it. No hits for {bat}, and we're in the {inning}.",
    "Everybody in that dugout knows it. {bat} {bat:do} not have a hit, here in the {inning}.",
  ],
  streak: [
    "That's {retired} in a row set down for {field}.",
    "{retired} straight retired by {field} pitching.",
  ],
  fewHits: ["Only {hits} so far for {bat}. {field} pitching has been stingy."],
  multiHit: [
    "{hitCount} hits already for {batter}. Seeing it like a beach ball.",
    "{batter} has {hitCount} hits today, and I wouldn't bet against another.",
  ],
  perfectDay: ["{batter} hasn't made an out yet today."],
  homeredToday: ["{batter} already has a home run in this game. I'd pitch accordingly."],
  hitless0for: [
    "{batter} is still looking for the first hit of the day.",
    "It's been a quiet day for {batter}, oh for {atBats}. That can turn in a hurry.",
  ],
  struckOutTwice: [
    "{batter} has struck out {ks} times today. Just put the ball in play here.",
    "{ks} strikeouts for {batter}. {pitcher} is not going to give in now.",
  ],
  loaded: [
    "Full house, and {batter} up. This is the at-bat.",
    "{pitcher} can't pitch around anybody now.",
    "Bases loaded. There's nowhere to put anybody, Walt.",
    "Nowhere to hide with the bases full. You have to throw a strike.",
  ],
  loadedNobodyOut: [
    "Three on, nobody out. {pitcher} is going to earn it here.",
    "Bases loaded and nobody out. If you get out of this with one run, you're thrilled.",
  ],
  scoringTwoOut: [
    "Two down, runner in scoring position. This is where games turn.",
    "{batter} just needs a single.",
    "Two-out hits win ball games. Here's a chance.",
    "One pitch from getting out of it, and one swing from trouble.",
  ],
  thirdLessThanTwo: [
    "Ninety feet. Infielders have a decision to make on a ground ball.",
    "Runner at third, less than two out. A fly ball does the job.",
    "You just need to get this one in the air. That run is ninety feet away.",
  ],
  firstBaseDoublePlay: [
    "Keep it down, get a ground ball, and you're halfway out of trouble.",
    "{pitcher} would love a ground ball right about now.",
    "The infield will be thinking two here.",
  ],
  tyingRunOn: [
    "{bat} {bat:have} the tying run aboard.",
    "That runner matters, Walt. That's the one that ties it.",
    "That's the tying run on base, Walt.",
    "The tying run is out there now.",
  ],
  tyingRunUp: [
    "{batter} can tie it with one swing.",
    "One swing from a new ball game, with {batter} up.",
    "{batter} is the tying run.",
    "The tying run is standing in the box.",
  ],
  goAheadOn: [
    "{bat} {bat:have} the go-ahead run on base, and {batter} up.",
    "There's your go-ahead run. {pitcher} could use an out.",
    "The go-ahead run is on base.",
    "That's the lead standing out there on the bases.",
  ],
  winningRunOn: [
    "{batter} can send everybody home right here.",
    "A base hit might end it.",
    "That's the ball game standing on base, Walt.",
    "The winning run is aboard. Nobody's sitting down.",
  ],
  tiedLate: [
    "Tie game, and you can hear the vendors getting nervous.",
    "The next mistake might be the one we talk about on the way home.",
    "Tied, this late. Every pitch is a little louder.",
    "This is what you want. All even, late in the game.",
  ],
  oneRunLate: [
    "A one-run lead is about as comfortable as these chairs, Walt.",
    "One-run game, and it feels like it.",
    "One run. That's all that's in it.",
  ],
  bigLead: [
    "{leader} {leader:have} a comfortable cushion. Now you just throw strikes.",
    "A {lead}-run lead changes how you pitch. Go right after people.",
  ],
  comeback: ["{bat} {bat:have} come back from {deficit} down in this game. That's no small thing."],
  extraRunner: [
    "In extra innings, you start with that runner at second. Changes everything.",
    "Remember, the runner at second is there by rule in extras. You're in trouble before you throw a pitch.",
  ],
  extras: ["Free baseball, Walt. I've got nowhere to be."],
  longAtBat: [
    "{seen} pitches to {batter}. Somebody's got to give.",
    "That's {seen} pitches in this at-bat. What a battle.",
    "{seen} pitches and still going. {batter} is making {pitcher} work.",
  ],
  ahead: [
    "{pitcher} needs a strike, and everybody in the park knows it.",
    "{batter} is ahead, {count}. Sit on one pitch in one spot.",
    "That's a hitter's count. I'd be looking for something hard.",
  ],
  behind: [
    "Two strikes and room to work. I'd be choking up on that bat.",
    "{pitcher} has room to play with here. Nothing has to be a strike.",
    "{pitcher} can go anywhere from here. I'd expect something that starts as a strike and doesn't finish as one.",
    "Now {batter} has to protect. Just foul off the tough ones.",
  ],
  full: [
    "Somebody's about to be happy.",
    "Everybody's made up their mind but the ball.",
    "Payoff pitch. This is the fun part.",
  ],
  baserunnersNone: ["Nobody on. {pitcher} can work out of the full windup, nice and easy."],
} as const satisfies Record<string, readonly string[]>;

/** Harmless ballpark talk. Opinions only, no claims about this game or these players. */
export const CHATTER = [
  "I could watch infielders take ground balls all day.",
  "My first glove was two sizes too big. I never did grow into it.",
  "There's an art to pine tar, and it's mostly laundry.",
  "People ask me what the hardest thing in baseball is. It's the parking.",
  "You can tell a lot about a hitter by what they do with their feet.",
  "I've never trusted a pitcher who smiles.",
  "Every ballpark has one fan who knows more than both of us, Walt.",
  "A bad hop is just baseball reminding you who's in charge.",
  "I keep score in pencil. I've been hurt before.",
  "Catchers squat a couple hundred times a game. My knees ache just saying it.",
  "Hitting is timing. Pitching is upsetting timing. That's the whole sport.",
  "The best seat at a ballpark is any of them.",
  "I like a manager who sits still. It makes the other dugout nervous.",
  "Baseball's the only game where the defense has the ball. Think about that one, Walt.",
];
export const CHATTER_REPLY = [
  "I'll take your word for it, Josie.",
  "Duly noted.",
  "That's why you've got the other microphone.",
  "I've heard worse theories.",
  "Hard to argue with that.",
];
