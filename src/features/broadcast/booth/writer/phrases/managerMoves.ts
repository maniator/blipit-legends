import type { ManagerStory } from "../managerMoves";

/**
 * A move and what followed it: Walt states the facts, Josie has the last word. Nobody is named,
 * so every pair works in any game and can be recorded as it stands.
 */
export const MANAGER_STORY: Record<ManagerStory, readonly (readonly [string, string])[]> = {
  pinch_hitter_came_through: [
    ["That's the pinch-hitter who did that.", "Off the bench, cold hands and all. I love it."],
    [
      "The manager went to the bench, and the bench came through.",
      "Somebody's getting a pat on the back.",
    ],
    ["One swing off the bench, and there it is.", "You sit for two hours for that one at-bat."],
    ["The pinch-hitter delivers.", "Look at that dugout. They're happier than the hitter is."],
  ],
  steal_then_scored: [
    ["And that's the runner who stole the base.", "Funny how that base matters later."],
    [
      "Remember the stolen base? That runner just scored.",
      "I remember. The catcher remembers, too.",
    ],
    ["The steal, and then the run.", "Ninety feet. It's worth the dirty uniform."],
  ],
  bunt_then_scored: [
    [
      "The runner they bunted over comes in to score.",
      "Nobody cheers for a bunt until right about now.",
    ],
    ["They gave up an out for that base, and here's the run.", "That's a good trade, today."],
    ["First the bunt, and now the run.", "Whoever got that bunt down should get half of it."],
  ],
  walk_then_runs: [
    [
      "That's after the intentional walk.",
      "You put somebody on for free, and you hold your breath.",
    ],
    [
      "They walked a hitter on purpose, and now there's a run in.",
      "I've been the catcher in that one. Long night.",
    ],
    ["The walk was on purpose. The rest of it wasn't.", "No. You don't draw it up like that."],
  ],
  walk_then_escaped: [
    ["They put a runner on with the walk, and nobody scored.", "Now it looks like a great idea."],
    ["An intentional walk, and they're out of the inning.", "The manager can sit down now."],
    ["The free pass doesn't cost them.", "Everybody in that dugout just started breathing."],
  ],
  new_pitcher_got_out_of_it: [
    [
      "The new pitcher came in with runners on, and nobody scored.",
      "That's the whole job. Clean up somebody else's mess.",
    ],
    [
      "In from the bullpen, and out of the inning.",
      "Best walk in baseball, back to the dugout after that.",
    ],
    [
      "That's what they brought in the new pitcher for.",
      "And you'll never see it in the headlines.",
    ],
  ],
  new_pitcher_was_hit: [
    [
      "A run comes in on the new pitcher.",
      "Tough spot. The bases weren't empty when you got the ball.",
    ],
    [
      "They went to the bullpen, and the run scores anyway.",
      "Some days you make the call and it doesn't call back.",
    ],
    [
      "That's a rough welcome for the new pitcher.",
      "Short memory. You need a short memory out there.",
    ],
  ],
};
