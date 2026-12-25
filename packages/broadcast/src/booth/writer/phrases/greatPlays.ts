import type { GreatPlay } from "@blipit/scene3d/timeline/types";

/** While somebody runs after it. Just as true when it falls in as when it is caught. */
export const CHASE = [
  "He's on the run!",
  "He's got a long way to go!",
  "He's going after it!",
  "He's really moving!",
];

/** Outs that somebody had to earn. Each is one breath that climbs, so it is recorded whole. */
export const GREAT_PLAY: Record<GreatPlay, string[]> = {
  dive: [
    "He dives, and he's got it! What a catch!",
    "Laid out for it, and he made the catch! Oh, what a play!",
    "He left his feet, and he held on! Unbelievable!",
    "A diving catch! He took a hit away right there!",
    "He got there! He dove for it, and he got there!",
    "Full dive, and it's in the glove! What an effort!",
  ],
  stop: [
    "He dives, he stops it, and he throws him out! What a play!",
    "A diving stop, he's up, and he got him! Unbelievable!",
    "He dives for it, he's got it, and he gets the out! Oh, what a play!",
    "Down he goes to stop it, and he still throws him out!",
  ],
  leap: [
    "Up he goes, and he's got it! What a catch!",
    "He jumps, and he pulls it down! Oh, what a grab!",
    "He went way up for it, and he brought it back down!",
  ],
  run: [
    "On the run, and he's got it! Nice catch!",
    "He ran a long way for that one, and he got there!",
    "He runs it down! That's a terrific play!",
    "He chased it all the way down, and he's got it!",
    "Still running, and he makes the catch! Beautiful!",
  ],
  hole: [
    "To his backhand, the long throw, and he got him! What a play!",
    "Way over to his backhand, and he throws him out! Terrific!",
    "He went a long way to get it, and what a throw!",
    "Backhand stop, big throw, got him! Oh, that's pretty!",
  ],
  turn: [
    "Double play! They turned that one beautifully!",
    "That's one, and that's two! What a double play!",
    "They turn it in a hurry! A gorgeous double play!",
    "{ifSecond}To second for one, back to first, double play!",
    "There's one, and there's two! Double play!",
    "Two for the price of one! {batter} is doubled up.",
  ],
  snag: [
    "Snagged it! What a pair of hands!",
    "{ifRocket}He speared it! That ball was a rocket!",
    "Got it! He hardly had time to move!",
    "What a stab! He took a hit away!",
    "Snagged! {batter} is robbed.",
  ],
};

const ANY = [
  "Oh, that's a beautiful play!",
  "How did he get to that one?",
  "The pitcher owes him a steak dinner!",
  "I'd pay to see that one again!",
];
const CATCH = [...ANY, "What a catch! What a catch!", "You can't teach that! He just wanted it!"];
/** Jim, once the noise dies down. */
export const GREAT_PLAY_REACTION: Record<GreatPlay, string[]> = {
  dive: [
    ...CATCH,
    "That's dirt from his chin to his belt!",
    "Oh my goodness! How did he get to that one?",
  ],
  stop: [...ANY, "That's dirt from his chin to his belt!"],
  leap: CATCH,
  run: [
    ...ANY,
    "Oh my goodness! How did he get to that one?",
    "He was moving the second it left the bat!",
    "Good jump, good route, great catch!",
  ],
  hole: [...ANY, "Look at that arm! That's a long throw!"],
  turn: ["Quick feet, quick hands! That's how you do it!"],
  snag: [...ANY, "That's pure reflex, Walt!", "I think he caught that in self-defense!"],
};
