/**
 * Who says what in the clips people hear up close or in a mass. Each voice is described in words
 * and invented by the speech model, so no real person is copied. See README.md.
 *
 * A line is { text, voice, take }: `take` picks one of several readings. Dots with spaces around
 * them are pauses; build.mjs cuts there, so one breath gives several shouts by the same person.
 */
const line = (text, voice, take = 0) => ({ text, voice, take });

const PLATE =
  "Gruff older American baseball umpire with a deep hoarse voice, calling loudly and with authority, not screaming. Low pitched, rough, natural.";
const BASES =
  "An American baseball base umpire in his forties, out on the infield, yelling calls across the field with urgency and authority. Loud, throaty, natural.";
/**
 * One person's clips, spoken in a single breath so they stay the same person, then cut apart at
 * the longest pauses. `clips` names each piece in the order it is spoken.
 */
const session = (voice, said, take = 0) => ({
  clips: Object.keys(said),
  line: line(Object.values(said).join(" ... "), voice, take),
});

/** Never say where the pitch was: the picture may show otherwise. */
export const UMPIRE_SESSIONS = [
  session(PLATE, {
    strike_1: "Strike!",
    ball_1: "Ball.",
    strike_2: "That's a strike!",
    foul_1: "Foul!",
    strike_3: "Hey, strike!",
    strikeout_1: "Strike three!",
  }),
  session(PLATE, {
    ball_2: "That's a ball.",
    foul_2: "Foul ball!",
    strikeout_2: "Strike three, you're out!",
    ball_3: "Ball!",
    play_ball_1: "Play ball!",
  }),
  session(
    BASES,
    {
      out_1: "He's out!",
      safe_1: "Safe!",
      out_2: "Out!",
      safe_2: "He's safe!",
      out_3: "You're out!",
      safe_3: "Safe, safe!",
    },
    1,
  ),
];

/**
 * Fielders shouting to each other: one man per part of the field. The model drifts into high
 * voices when told to yell, so these are the takes that are plainly grown men. `cuts` gives the
 * places, in seconds, where the longest pauses would cut in the middle of a shout, and `until`
 * where the last shout is long enough. Neighbors have different takes, because voices.py speaks
 * lines with the same take together, and that changes how they come out.
 */
export const PLAYER_SESSIONS = {
  infield: {
    ...session(
      "A gruff grown American man, thirty-five, with a deep baritone voice. A baseball third baseman calling out firmly to his teammates across the infield. Loud and short, from the chest, low pitched, natural.",
      {
        got: "I got it, I got it!",
        mine: "Mine, mine!",
        yours: "You take it, you take it!",
      },
      0,
    ),
    cuts: [2, 3.9],
    until: 5.3,
  },
  outfield: session(
    "A big, burly grown American man, thirty-five, with a deep bass voice. A baseball center fielder calling out firmly to his teammates across the outfield. Loud and short, from the chest, low pitched, natural.",
    {
      got: "I got it, I got it!",
      mine: "Mine! Mine!",
      yours: "You got it, you got it!",
    },
    1,
  ),
  short: {
    ...session(
      "A grown Dominican man, thirty-five, with a deep baritone voice and a light Spanish accent. A baseball shortstop calling out firmly in English to his teammates. Loud and short, from the chest, low pitched, natural.",
      {
        got: "I got it, I got it!",
        mine: "Mine, mine!",
        yours: "Take it, take it!",
        going: "He's going!",
      },
      4,
    ),
    cuts: [1.5, 3, 5],
  },
  catcher: {
    ...session(
      "A stocky grown American man, forty, with a deep, hoarse, gravelly voice. A baseball catcher barking orders to his infielders. Loud and short, from the chest, low pitched, natural.",
      {
        got: "I got it, I got it!",
        one: "One, one!",
        two: "Two, two!",
      },
      2,
    ),
    unused: ["two"],
  },
};

/** The stadium announcer: old, low, slow and formal, so nobody mistakes him for the booth. */
export const PA_SESSION = session(
  "Elderly American gentleman with a rich low baritone. Measured, warm and ceremonial, like the classic voice of an old ballpark. Unhurried, precise diction, low pitch, relaxed. A long silence between announcements.",
  {
    pregame: "Good evening, everybody, and welcome to the ballpark. It's time for baseball!",
    stretch: "Ladies and gentlemen, please rise, for the seventh inning stretch!",
    pitching_change: "Your attention, please: there is a pitching change.",
    postgame: "Thank you for joining us today. Please drive home safely, and come back soon.",
  },
);

const VENDORS = [
  line(
    "Peanuts! Get your peanuts here!",
    "A cheerful, booming American ballpark vendor in his sixties with a gravelly New York voice, hollering a sing-song sales pitch up the stadium aisle.",
  ),
  line(
    "Hot dogs! Hot dogs here!",
    "A husky middle-aged American ballpark hot dog vendor, hollering his sing-song sales cry to the back rows, drawing out the words.",
  ),
  line(
    "Ice cold lemonade! Lemonade here!",
    "An energetic young man selling lemonade at a ballpark, calling out loudly in a bright, sing-song cry.",
  ),
  line(
    "Popcorn! Fresh popcorn!",
    "A lively middle-aged American woman selling popcorn in the stands of a ballpark, calling out loudly in a sing-song cry.",
  ),
];

const at = "at a baseball game, shouting happily from the stands, spontaneous and natural";
/** Single fans heard over the murmur. Nothing here may claim anything about the game. */
const FANS = [
  line("Come on now, let's go!", `A big, loud American man in his forties ${at}.`),
  line("Here we go! Here we go!", `An excited American teenage boy ${at}.`),
  line("Let's go, baby!", `A hoarse, enthusiastic American woman in her thirties ${at}.`),
  line("You got this!", `An encouraging American mom with a warm, bright voice ${at}.`),
  line("Hey, over here! Two, please!", `A laughing American man in his thirties ${at}.`),
  line("Come on, blue!", `A grumpy old American man with a Boston accent ${at}, exasperated.`),
  line("Woo! Let's go!", `A young American woman, thrilled and laughing, ${at}.`),
  line("Down in front!", `An annoyed older American man with a rough voice ${at}, half joking.`),
];

const player = "in the dugout, clapping and chattering to a teammate, loud, natural, encouraging";
const DUGOUT = [
  line("Good eye, good eye!", `A veteran American baseball player ${player}.`),
  line("Come on now, let's go, right here!", `A deep-voiced American baseball coach ${player}.`),
  line("Way to battle, kid!", `A raspy old American baseball manager ${player}.`),
  line("Hey, watch the runner!", `An alert Dominican American ballplayer ${player}.`),
  line("Atta boy, stay with it!", `A Southern American baseball coach with a drawl ${player}.`),
  line("Two hands, two hands!", `A young American baseball player ${player}.`),
];

const PEOPLE = [
  "A big American man in his forties with a deep, rough voice",
  "An American woman in her twenties with a bright, clear voice",
  "A skinny American teenage boy with a cracking voice",
  "An American woman in her fifties with a husky, smoky voice",
  "An old American man with a thin, gravelly voice",
  "An American man in his twenties with an ordinary, energetic voice",
  "A middle-aged Latina woman with a warm, loud voice",
  "A Black American man in his thirties with a rich, resonant voice",
  "An American college girl with a high, piercing voice",
  "A stocky New York man in his fifties with a nasal, brash voice",
  "An elderly American grandmother with a gentle, wavering voice",
  "A Southern American man in his forties with a relaxed drawl",
  "An American woman in her thirties with a low, dry voice",
  "A tall American man in his thirties with a hoarse, worn-out voice",
];
const CHATTER = [
  "Do you want another hot dog, or should we wait for the next inning?",
  "I told you we should have parked on the other side of the bridge.",
  "He looked pretty good out there last week, I thought.",
  "Hey, can you pass me those napkins? Thanks.",
  "My grandfather used to bring me here every single summer.",
  "No, no, that's the shortstop. The other one's in left field.",
  "It is a beautiful night for a ball game, isn't it?",
  "Oh, when do they shoot off the fireworks?",
  "They've got to get somebody warmed up in the bullpen.",
  "Ha! So then she says to me, that's not even my dog!",
  "Two of those, please, and a large lemonade. Keep the change.",
  "I haven't seen a crowd like this since opening day.",
];
const everyone = (text, mood) =>
  PEOPLE.map((person) => line(text, `${person}, a fan at a packed baseball stadium, ${mood}.`));

export const CROWD_LINES = {
  chatter: [0, 5].flatMap((step) =>
    PEOPLE.map((person, i) =>
      line(
        CHATTER[(i + step) % CHATTER.length],
        `${person}, chatting casually with a friend. Relaxed everyday conversation, quick and unrehearsed.`,
      ),
    ),
  ),
  cheer: everyone(
    "Wooooo! ... Yeah! ... Yes! ... Let's go!",
    "screaming with joy after a home run",
  ),
  groan: everyone("Ohhhh... ... Awww, no!", "groaning loudly in disappointment"),
  gasp: everyone("Ohh! ... Whoa!", "gasping loudly in sudden surprise"),
  boo: everyone("Boooooo! ... Booooo!", "booing loudly, long and drawn out"),
  hey: everyone("Hey! ... Hey! ... Hey!", "shouting along with a chant"),
  charge: everyone("Charge! ... Charge!", "yelling along with the whole crowd"),
  vendor: VENDORS,
  fan: FANS,
  dugout: DUGOUT,
};
