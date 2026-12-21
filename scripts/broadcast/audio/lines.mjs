/** Everything anyone says in the pre-rendered clips. Text in slashes is phonemes. */
export const CROWD_VOICES = [
  ..."alloy aoede bella heart jessica kore nicole nova river sarah sky"
    .split(" ")
    .map((v) => `af_${v}`),
  ..."adam echo eric fenrir liam michael onyx puck".split(" ").map((v) => `am_${v}`),
  ..."alice emma isabella lily".split(" ").map((v) => `bf_${v}`),
  ..."daniel fable george lewis".split(" ").map((v) => `bm_${v}`),
];

const CHATTER = [
  "Do you want another hot dog, or should we wait for the next inning?",
  "I told you we should have parked on the other side of the bridge.",
  "He looked pretty good out there last week, I thought.",
  "Hey, can you pass me those napkins? Thanks.",
  "My grandfather used to bring me here every single summer.",
  "No, no, that's the shortstop. The other one's in left field.",
  "It is a beautiful night for a ball game, isn't it?",
  "Mom, when do they shoot off the fireworks?",
  "They've got to get somebody warmed up in the bullpen.",
  "So then she says to me, that's not even my dog!",
  "Two of those, please, and a large lemonade. Keep the change.",
  "I haven't seen a crowd like this since opening day.",
];

const VENDORS = [
  ["Peanuts! Get your peanuts here!", "am_onyx", 0.95],
  ["Hot dogs! Hot dogs here!", "am_eric", 0.95],
  ["Ice cold lemonade! Lemonade here!", "am_puck", 1],
  ["Popcorn! Fresh popcorn!", "af_kore", 0.95],
];

/** Single fans heard over the murmur. Nothing here may claim anything about the game. */
const FANS = [
  ["Come on now, let's go!", "am_puck", 0.95],
  ["Here we go, here we go!", "am_liam", 1],
  ["Let's go, baby!", "af_nova", 0.95],
  ["You got this!", "af_jessica", 0.95],
  ["Hey, over here! Two, please!", "am_echo", 1],
  ["Come on, blue!", "am_michael", 0.95],
  ["Woo! Let's go!", "af_sky", 0.95],
  ["Down in front!", "am_adam", 0.95],
];

const DUGOUT = [
  ["Good eye, good eye!", "am_michael", 1.1],
  ["Come on now, let's go, right here!", "am_adam", 1.1],
  ["Way to battle, kid!", "am_onyx", 1.1],
  ["Hey, watch the runner!", "am_fenrir", 1.1],
  ["Atta boy, stay with it!", "am_echo", 1.1],
  ["Two hands, two hands!", "am_liam", 1.1],
];

const everyone = (texts, speed) =>
  CROWD_VOICES.flatMap((voice) => texts.map((text) => [text, voice, speed]));

/** kind → [text, voice, speed][] */
export const CROWD_LINES = {
  chatter: CROWD_VOICES.flatMap((voice, i) =>
    [0, 5, 7].map((step) => [CHATTER[(i + step) % CHATTER.length], voice, 1.05]),
  ),
  cheer: everyone(["/jˈɛːːə!/", "/wˈuːːː!/", "/jˈɛs!/", "Let's go!"], 0.85),
  groan: everyone(["/ˈɔːːː…/", "/nˈoːːː!/"], 0.75),
  gasp: everyone(["/ˈoːː!/", "/wˈoːə!/"], 0.85),
  boo: everyone(["/bˈuːːːː!/"], 0.65),
  hey: everyone(["Hey!"], 0.95),
  charge: everyone(["Charge!"], 0.85),
  vendor: VENDORS,
  fan: FANS,
  dugout: DUGOUT,
};

const umpire = (texts, voice, speed) => texts.map((text) => [text, voice, speed]);
/** One clip per entry; several entries are alternate takes. */
export const UMPIRE_LINES = {
  // Never say where the pitch was or how the strike came: the picture may show otherwise.
  ball: umpire(["Ball.", "That's a ball.", "Ball!"], "am_onyx", 1),
  strike: umpire(["Strike!", "That's a strike!", "Hey, strike!"], "am_fenrir", 0.85),
  strikeout: umpire(["Strike three!", "Strike three! You're out!"], "am_fenrir", 0.85),
  foul: umpire(["Foul!", "Foul ball!"], "am_onyx", 0.95),
  out: umpire(["He's out!", "Out!", "You're out!"], "am_fenrir", 0.85),
  safe: umpire(["Safe!", "He's safe!", "Safe! Safe!"], "am_fenrir", 0.9),
  play_ball: umpire(["Play ball!"], "am_onyx", 0.85),
};

const pa = (text) => [text, "af_sarah", 0.92];
export const PA_LINES = {
  pregame: pa("Good evening, everybody, and welcome to the ballpark! It's time for baseball!"),
  stretch: pa("Ladies and gentlemen, please rise for the seventh inning stretch!"),
  pitching_change: pa("Your attention please. There is a pitching change."),
  postgame: pa("Thank you for joining us today. Please drive home safely, and come back soon!"),
};
