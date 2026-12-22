import * as React from "react";

import { HelpList, HelpNote, HelpTable } from "@feat/help/components/HelpBlocks";

import type { HelpTopic } from "../types";

export const rules: HelpTopic = {
  id: "rules",
  icon: "📖",
  title: "House rules and seeds",
  summary: "How this game differs from MLB, and replaying a game.",
  intro:
    "The game follows modern MLB rules with a few simplifications. A seed lets you play the same game again.",
  sections: [
    {
      id: "extra-innings",
      title: "Extra innings",
      keywords: "tie tenth 10th ghost runner automatic second base",
      body: (
        <p>
          From the tenth inning on, every half-inning starts with a runner on second base, as in the
          MLB regular season. Play goes on until one team leads at the end of an inning.
        </p>
      ),
    },
    {
      id: "differences",
      title: "Different from MLB",
      keywords: "rules realism dh designated hitter steal home errors double switch",
      body: (
        <HelpTable
          caption="House rules"
          columns={["Topic", "In this game"]}
          rows={[
            [
              "Pitchers batting",
              "Never. There is always a designated hitter, whatever you pick in season setup.",
            ],
            ["Errors", "There are none, so the scoreboard shows only R and H."],
            ["Stealing home", "Not possible. Runners can steal second and third."],
            ["Coming back in", "A player who is replaced is out for the rest of the game."],
            ["Defensive shift", "Off by default, and you can turn it on in Decision Tuning."],
            ["Injuries", "There are none."],
          ]}
        />
      ),
    },
    {
      id: "seeds",
      title: "Play the same game again",
      keywords: "seed repeat replay random same identical share",
      body: (
        <>
          <p>
            The <strong>Seed</strong> on the setup screen decides the luck. Note it down and use it
            again to get the same game, pitch for pitch.
          </p>
          <HelpList>
            <li>Use the same two teams with the same lineups and starting pitchers.</li>
            <li>Keep the same settings, and make the same choices if you manage.</li>
            <li>Change any of those and the game goes its own way.</li>
          </HelpList>
          <HelpNote>
            A new random seed is filled in for you each time. If you clear the box, you get a random
            game.
          </HelpNote>
        </>
      ),
    },
  ],
  related: ["baseball-basics", "decision-tuning", "glossary"],
};
