/**
 * The introductions before the first pitch. On the recorded ones, places and names are sentences
 * of their own, so that a few recordings make up every batting order there can be.
 */

export const STARTERS = [
  "Your starting pitchers. {awayPitcherFull} for {away}, and {homePitcherFull} for {home}.",
  "On the mound today, {awayPitcherFull} goes for {away}. {homePitcherFull} gets the ball for {home}.",
  "{ifRecorded}Let's meet the starting pitchers. Starting for the visitors. {awayPitcher}. And for the home team. {homePitcher}.",
];
/** Nobody can see him on the radio. */
export const STARTERS_RADIO = [
  "Your starting pitchers. {awayPitcherFull} for {away}, and {homePitcherFull} for {home}. {homePitcher} is out on the mound now, getting loose.",
  "{homePitcherFull} is out there now, taking his warm-up pitches for {home}. {awayPitcherFull} will go for {away}.",
];

export const LINEUP = [
  "Here's how {team} line{team:s} up.",
  "The batting order for {team}.",
  "Here's the batting order for {team}.",
];
export const LINEUP_NEXT = [
  "And for {team}.",
  "Now the batting order for {team}.",
  "Here's the batting order for {team}.",
];
/** For a team whose name nobody has recorded. */
export const LINEUP_UNNAMED = {
  0: "{ifRecorded}Here's the batting order for the visitors.",
  1: "{ifRecorded}Here's the batting order for the home team.",
} as const;
export const LINEUP_END = ["{ifRecorded}And that's the lineup."];
export const LINEUP_REPLY = [
  "That's a tough group to pitch to.",
  "I like the top of that order.",
  "Get the leadoff man on, and everybody behind him has it easier.",
  "I'll be watching the first three.",
  "Let's see which one of them gets the first hit.",
  "The bottom of the order can hurt you too.",
];

/** Where each hitter plays, the way it is read out. */
export const PLAYS: Record<string, string> = {
  P: "on the mound",
  C: "behind the plate",
  "1B": "at first base",
  "2B": "at second base",
  "3B": "at third base",
  SS: "at shortstop",
  LF: "in left field",
  CF: "in center field",
  RF: "in right field",
  DH: "the designated hitter",
};

const RECORDED = [
  "{ifRecorded}Batting {place}, the {position}. {name}.",
  // For the many names nobody has recorded.
  "{ifRecorded}Batting {place}, the {position}.",
];
/** One hitter in the order. The places that have a name of their own get it. */
export const PLACE: Record<"first" | "fourth" | "last" | "other", readonly string[]> = {
  first: [
    "Leading off, {plays}, {name}.",
    "{ifRecorded}Leading off, the {position}. {name}.",
    "{ifRecorded}Leading off, the {position}.",
  ],
  fourth: ["Batting cleanup, {plays}, {name}.", ...RECORDED],
  last: ["And batting {place}, {plays}, {name}.", ...RECORDED],
  other: ["{plays}, {name}.", ...RECORDED],
};
/** For long names, or an order in which not everybody's position is known. */
export const PLACE_SHORT = ["{name}."];
