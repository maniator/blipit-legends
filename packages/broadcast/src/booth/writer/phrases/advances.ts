/**
 * A fly ball with a runner on his way is called in two steps. The first comes at the catch, as he
 * leaves the bag, when nobody knows how it ends.
 */
export const RUNNER_GOES = {
  home: ["Caught, and here comes the runner!"],
  any: [
    "Caught, and the runner's going!",
    "Caught! They're going to test that arm!",
    "The runner's tagging!",
    "Tagging up, and here we go!",
    "{ifRecorded}The runner's going!",
    "{ifRecorded}There goes the runner!",
  ],
};
/** The second step, when he gets there. */
export const RUNNER_ARRIVES = {
  third: ["Safe at third!", "Made it to third!", "Got there! Ninety feet on a fly ball!"],
  second: ["And safe at second!", "Made it to second!"],
  out: [
    "The throw's in time! Double play!",
    "Got the runner! Two outs on one fly ball!",
    "The tag is down! Out! Double play!",
    "{ifRecorded}They got the runner! Double play!",
  ],
  home: ["Across the plate! The fly ball did it!"],
  /** With a throw to the plate. */
  challenged: ["Safe at the plate! A run scores!", "In ahead of the throw! That's a run!"],
};
/** What the runners did with an out. {base} is where the lead runner went. */
export const TAGGED_UP = {
  third: [
    "And the runner tags up, and moves to third.",
    "The runner tags, and takes third.",
    "And that moves the runner over to third.",
    "{ifFromSecond}The runner on second tags up, and makes it to third.",
    "{runner} tags up, and takes third.",
  ],
  second: [
    "And the runner tags up, and takes second.",
    "The runner tags, and makes it to second.",
    "{runner} tags up, and takes second.",
  ],
  both: ["Both runners tag up, and both move up a base.", "And the runners tag, and move up."],
};
/** Nobody has to tag up when the ball is on the ground. */
export const MOVED_OVER = {
  third: [
    "And the runner moves up to third.",
    "But that gets the runner over to third.",
    "The runner takes third on the play.",
    "{runner} moves up to third.",
  ],
  second: [
    "And the runner moves up to second.",
    "But that gets the runner over to second.",
    "{runner} moves up to second.",
  ],
  both: ["And both runners move up.", "But it moves both runners up a base."],
};
/** One runner scored on the fly, and another took a base behind him. */
export const BEHIND_THE_RUN = {
  third: ["And the other runner moves up to third.", "And the runner moves up to third."],
  second: ["And the other runner moves up to second."],
  both: ["And everybody moves up."],
};
/** One runner scored on the fly, and another did not make it. */
export const OUT_BEHIND_THE_RUN = ["But they get the other runner! Double play!"];
/** A fly ball that cost the runner too. */
export const RUNNER_OUT_ON_FLY = {
  tagging: [
    "It's caught. The runner tries to tag up, and is thrown out! Double play!",
    "Caught! The runner goes, here's the throw, and it's in time! Double play!",
  ],
  offTheBag: [
    "Caught, and the runner can't get back! Double play!",
    "It's caught, and they double off the runner!",
  ],
};
/** The runner caught off his bag by itself, once the catch has been called. */
export const RUNNER_TOO = ["They got the runner! Double play!"];
/** Jim, on a runner who took the extra base. */
export const TAG_UP_REACTION = [
  "That's a smart runner. Deep enough, and gone.",
  "Good read. No hesitation at all.",
  "That's ninety free feet, Walt.",
  "I love that. That's heads-up baseball.",
  "The bat made an out. The legs made up for it.",
  "I'd have tagged there too. You'd still be waiting.",
  "Once it's caught, it's a footrace. I lost those.",
];
