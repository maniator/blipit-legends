import * as React from "react";

import { HelpLink, HelpList, HelpTable } from "@feat/help/components/HelpBlocks";

import type { HelpTopic } from "../types";

export const stats: HelpTopic = {
  id: "stats",
  icon: "📊",
  title: "Stats explained",
  summary: "What AVG, OPS, ERA and the rest mean.",
  intro:
    "Hitters want high numbers. For pitchers, lower ERA and WHIP are better. Career Stats adds up every game that was played or watched to the end.",
  sections: [
    {
      id: "batting",
      title: "Batting",
      keywords: "average on base slugging hits home runs",
      body: (
        <HelpTable
          caption="Batting stats"
          columns={["Stat", "What it is"]}
          rows={[
            ["AB", "At-bats: turns that ended in a hit or an out. Walks don't count."],
            ["H", "Hits."],
            ["1B, 2B, 3B, HR", "Singles, doubles, triples and home runs."],
            ["BB", "Walks."],
            ["K", "Strikeouts."],
            ["RBI", "Runs that scored because of this batter."],
            ["AVG", "Hits divided by at-bats. Around .300 is very good."],
            ["OBP", "How often the batter gets on base, walks included."],
            ["SLG", "Bases per at-bat. Rewards extra-base hits."],
            ["OPS", "OBP plus SLG. Above .800 is very good."],
          ]}
        />
      ),
    },
    {
      id: "pitching",
      title: "Pitching",
      keywords: "earned run average innings save hold blown",
      body: (
        <HelpTable
          caption="Pitching stats"
          columns={["Stat", "What it is"]}
          rows={[
            [
              "IP",
              "Innings pitched. The digit after the point is outs, so 5.2 is five innings and two outs.",
            ],
            ["R and ER", "Runs, and earned runs, given up."],
            ["ERA", "Earned runs per nine innings. Under 4.00 is good."],
            ["WHIP", "Walks and hits per inning. Under 1.30 is good."],
            ["SV", "Saves: finishing a close win."],
            ["HLD", "Holds: protecting a close lead before the final pitcher."],
            ["BS", "Blown saves: losing a close lead."],
          ]}
        />
      ),
    },
    {
      id: "career",
      title: "Career Stats",
      keywords: "history leaders player page where find missing button",
      body: (
        <HelpList>
          <li>
            <strong>Career Stats</strong> appears on the home screen after your first finished game.
          </li>
          <li>
            Leaders need a little playing time first: 20 at-bats for batting average and 10 innings
            for ERA.
          </li>
          <li>Tap a column heading to sort, or a player to see every game they played.</li>
          <li>
            League games{" "}
            <HelpLink to="leagues" section="quick-results">
              simulated in the background
            </HelpLink>{" "}
            count in the team&apos;s record, but add no player stats.
          </li>
        </HelpList>
      ),
    },
  ],
  related: ["game-screen", "teams", "glossary"],
};
