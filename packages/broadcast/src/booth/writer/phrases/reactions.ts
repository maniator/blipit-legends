import type { BattedResult } from "@feat/gameplay/context/playEvents";

/** Color: Jim, dry, curious, a hitter's sympathy. Reactions to what everyone just saw. */
export const REACTION: Partial<Record<BattedResult | "strikeout" | "walk", string[]>> = {
  homerun: [
    "Oh, {batter} knew it. Everybody in the park knew it.",
    "You make a mistake with that {pitch}, and that's what a big-league swing does to it.",
    "The sound told you, Walt. You didn't even have to look up.",
    "That {pitch} was right where {batter} wanted it.",
    "No doubt about it. That was just a beautiful swing.",
    "{pitcher} would love to have that {pitch} back.",
    "All the way through the ball, balanced, and look at the finish.",
  ],
  triple: [
    "Out of the box hard, and never thinking about stopping at second. That's what made that a triple.",
    "The most exciting play in the game, if you ask me.",
    "I get tired just watching that, Walt.",
  ],
  double: [
    "That's just good hitting. Stayed on the {pitch} and drove it.",
    "Got the barrel to it, and ran hard from the start.",
    "{batter} got a {pitch} to handle, and didn't miss it.",
    "Now you're in business. One swing, and you're in scoring position.",
  ],
  single: [
    "That's a good piece of hitting. Nothing fancy.",
    "They all look like line drives in the box score, Walt.",
    "Short swing, good result.",
    "{batter} didn't try to do too much with that {pitch}.",
    "It counts the same whether you hit it hard or not.",
  ],
  double_play: [
    "That's a pitcher's best friend, right there.",
    "One pitch, two outs. {pitcher} will take that every time.",
    "Watch how quick that turn was. That's a lot of ground balls in practice.",
    "Boy, that takes the air right out of an inning.",
  ],
  reached_on_error: [
    "They'd like that one back.",
    "You can't give a big-league lineup an extra out.",
  ],
  fielders_choice: ["Good decision. Take the out they give you."],
  line_out: [
    "Baseball's not fair sometimes. That was hit on the screws.",
    "You do everything right, and somebody's standing there.",
    "I'd take that swing again tomorrow.",
  ],
  fly_out: [
    "Just missed that one.",
    "A little too far under it.",
    "{batter} got a good look at that {pitch}, too.",
  ],
  sacrifice_fly: [
    "That's a productive out. The dugout will be happy with that.",
    "You just want something in the air there, and {batter} got it.",
  ],
  sacrifice_bunt: [
    "It's a lost art, Walt, and that was a good one.",
    "Textbook. Gave up the out, got the base.",
  ],
  bunt_out: ["Bunting's harder than it looks. Ask anybody who's tried it."],
  pop_out: ["Tried to do a little too much with that one."],
  ground_out: [
    "Pitcher's pitch. Rolled right over it.",
    "That's what {pitcher} was looking for.",
    "The {pitch} had {batter} out in front, just a touch.",
  ],
  strikeout: [
    "That {pitch} was just mean.",
    "I don't know what you're supposed to do with that {pitch}.",
    "{pitcher} set that up nicely.",
    "That's a long walk back to the dugout.",
    "Good morning, good afternoon, and good night.",
    "You could see {batter} was looking for something else.",
    "Nothing you can do but tip your cap.",
  ],
  walk: [
    "Good eye. That's as good as a hit.",
    "{pitcher} doesn't want to be giving those away.",
    "Those have a way of coming around to score.",
    "Patient at-bat. {batter} never chased.",
  ],
};
export const STRANDED_REACTION = [
  "Big out. {field} needed that one.",
  "That is a huge out for {pitcher}.",
  "They had something cooking there, and {pitcher} put the lid on it.",
];
export const LEAD_CHANGE_REACTION = [
  "What a time to do it.",
  "And just like that, it's a different ball game.",
  "Listen to that dugout. That one mattered.",
];
export const COMEBACK_REACTION = [
  "They were down {deficit} in this game, Walt. Down {deficit}.",
  "You never leave early. {bat} trailed by {deficit}, and here we are.",
];
export const STEAL_REACTION = {
  safe: [
    "You steal that on the pitcher, not the catcher.",
    "That puts a little pressure on {pitcher}.",
    "Good read, good jump, good slide. That's how you do it.",
  ],
  out: [
    "What a throw. Right on the bag.",
    "That'll slow down the running game.",
    "You live with that. You've got to take the chance sometimes.",
  ],
  home: [
    "He tried to steal home, and they cut him down.",
    "That is a bold send, and the throw won it.",
    "You don't see a play at the plate on a steal very often.",
  ],
};
export const HIT_BY_PITCH_REACTION = [
  "That one caught him. He'll take his base.",
  "You hate to see that. He's all right, and he gets first.",
  "Hit by the pitch. No argument, he takes his base.",
];
