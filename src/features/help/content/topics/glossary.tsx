import * as React from "react";

import { HelpTerms } from "@feat/help/components/HelpBlocks";

import type { HelpTopic } from "../types";

export const glossary: HelpTopic = {
  id: "glossary",
  icon: "🔤",
  title: "Glossary",
  summary: "Baseball words and abbreviations, A to Z.",
  intro: "Heard a word you don't know? Look it up here. For numbers, see Stats explained.",
  sections: [
    {
      id: "a-f",
      title: "A to F",
      body: (
        <HelpTerms
          terms={[
            ["Ball", "A pitch outside the strike zone that the batter doesn't swing at."],
            ["Bench", "Players who aren't in the lineup but can come in."],
            ["BF", "Batters faced by the current pitcher."],
            ["Bullpen", "The relief pitchers, and where they warm up."],
            ["Bunt", "Tapping the ball softly on purpose, usually to move a runner up."],
            ["Count", "Balls and strikes on the batter, balls first."],
            ["DH", "Designated hitter: bats, but doesn't play in the field."],
            ["Double play", "Two outs on one play."],
            ["Fielder's choice", "The defense gets a runner out instead of the batter."],
            ["Force", "A runner must move because the batter behind needs the base."],
            ["Full count", "Three balls and two strikes. The next pitch often decides it."],
          ]}
        />
      ),
    },
    {
      id: "g-p",
      title: "G to P",
      body: (
        <HelpTerms
          terms={[
            ["Half-inning", "One team's turn to bat."],
            ["IBB", "Intentional walk: letting a batter go to first on purpose."],
            ["LF, CF, RF", "Left, center and right fielders."],
            ["Lineup", "The nine batters, in the order they bat."],
            ["Pinch hitter (PH)", "A bench player who bats in place of someone else."],
            ["Pop-up", "A high, short hit that is easy to catch."],
          ]}
        />
      ),
    },
    {
      id: "r-z",
      title: "R to Z",
      body: (
        <HelpTerms
          terms={[
            ["Reliever (RP)", "A pitcher who comes in after the starter."],
            ["Sacrifice", "Making an out on purpose to move a runner up."],
            ["Sacrifice fly", "A caught fly ball that is deep enough for a runner to score."],
            ["Scoring position", "A runner on second or third, who can often score on a single."],
            ["Shift", "Moving infielders to where the batter usually hits the ball."],
            ["SS", "Shortstop: the infielder between second and third."],
            ["Starter (SP)", "The pitcher who begins the game."],
            ["Steal", "Running to the next base during a pitch."],
            ["Strike zone", "The area over home plate, roughly from the knees to the chest."],
            ["Walk", "A free trip to first after four balls."],
            ["Walk-off", "A win that ends the game the moment the home team takes the lead."],
          ]}
        />
      ),
    },
  ],
  related: ["baseball-basics", "stats"],
};
