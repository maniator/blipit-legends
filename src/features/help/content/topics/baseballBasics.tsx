import * as React from "react";

import { HelpLink, HelpList, HelpTable } from "@feat/help/components/HelpBlocks";
import { DiamondDiagram } from "@feat/help/components/HelpDiagrams";

import type { HelpTopic } from "../types";

export const baseballBasics: HelpTopic = {
  id: "baseball-basics",
  icon: "🧢",
  title: "Baseball in five minutes",
  summary: "Balls, strikes, outs and runs for first-time viewers.",
  intro:
    "Two teams take turns batting. A batter tries to get around four bases to score a run. After nine innings, the team with more runs wins.",
  sections: [
    {
      id: "diamond",
      title: "The field",
      keywords: "bases diamond pitcher batter home plate",
      body: (
        <>
          <p>
            The pitcher throws from the middle. The batter stands at home plate. Runners go
            counter-clockwise: first base, second, third, then home to score one run.
          </p>
          <DiamondDiagram />
        </>
      ),
    },
    {
      id: "count",
      title: "Balls and strikes",
      keywords: "count full 3-2 pitch foul walk strikeout",
      body: (
        <>
          <HelpList>
            <li>
              A <strong>strike</strong> is a swing that misses, or a good pitch the batter lets go
              by. Three strikes and the batter is out.
            </li>
            <li>
              A <strong>ball</strong> is a bad pitch the batter leaves alone. Four balls and the
              batter walks to first base for free.
            </li>
            <li>
              A <strong>foul</strong> is a ball hit out of play. It counts as a strike, but never as
              the third one.
            </li>
          </HelpList>
          <p>
            The count is always said balls first. &ldquo;3-1&rdquo; means three balls and one
            strike, which is good news for the batter.
          </p>
        </>
      ),
    },
    {
      id: "outs",
      title: "Outs and innings",
      keywords: "half inning top bottom nine",
      body: (
        <HelpList>
          <li>
            A batter is out on a strikeout, a caught ball, or a throw that beats them to base.
          </li>
          <li>Three outs end the turn. Then the other team bats.</li>
          <li>
            One inning is a turn each. The away team bats first (the <strong>top</strong>), then the
            home team (the <strong>bottom</strong>).
          </li>
          <li>A game is nine innings, or more if the score is tied.</li>
        </HelpList>
      ),
    },
    {
      id: "hits",
      title: "Hits and what runners do",
      keywords: "single double triple home run advance",
      body: (
        <HelpTable
          caption="What each hit does"
          columns={["Hit", "Batter goes to", "Runners"]}
          rows={[
            [
              "Single",
              "First base",
              "A runner on third scores. A runner on second often scores too. Others move up at least one base.",
            ],
            [
              "Double",
              "Second base",
              "Runners on second and third score. A runner on first reaches third and sometimes scores.",
            ],
            ["Triple", "Third base", "Everyone on base scores."],
            ["Home run", "All the way around", "Everyone scores, including the batter."],
            [
              "Walk",
              "First base",
              "Runners move up only if the runner behind pushes them along. A walk is not a hit.",
            ],
          ]}
        />
      ),
    },
    {
      id: "winning",
      title: "Who wins",
      keywords: "end game walk-off extra innings",
      body: (
        <HelpList>
          <li>
            If the home team is ahead after the top of the ninth, it wins without batting again.
          </li>
          <li>
            If the home team takes the lead in the bottom of the ninth or later, the game ends on
            the spot. That is a <strong>walk-off</strong>.
          </li>
          <li>
            A tie after nine goes to{" "}
            <HelpLink to="rules" section="extra-innings">
              extra innings
            </HelpLink>
            .
          </li>
        </HelpList>
      ),
    },
  ],
  related: ["game-screen", "glossary", "rules"],
};
