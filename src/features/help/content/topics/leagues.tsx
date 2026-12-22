import * as React from "react";

import { HelpLink, HelpList, HelpNote, HelpSteps } from "@feat/help/components/HelpBlocks";

import type { HelpTopic } from "../types";

export const leagues: HelpTopic = {
  id: "leagues",
  icon: "🏆",
  title: "League Mode",
  summary: "Run an eight-team season and crown a champion.",
  intro:
    "A season is eight teams playing 14 games each. Manage one of them, or sit back and watch the standings change.",
  sections: [
    {
      id: "start",
      title: "Start a season",
      keywords: "create new wizard setup autogen mixed handpick theme",
      body: (
        <>
          <HelpSteps>
            <li>
              On the home screen, press <strong>Start a Season</strong>, then start one from the
              Leagues page.
            </li>
            <li>
              Choose where the teams come from: <strong>All autogen</strong> makes all eight,{" "}
              <strong>Mixed</strong> uses some of yours, and <strong>Handpick</strong> uses eight of
              yours.
            </li>
            <li>
              With Mixed or Handpick, choose the team you will manage. In an all-autogen season you
              watch.
            </li>
            <li>
              Check the last step and press <strong>Create Season</strong>.
            </li>
          </HelpSteps>
          <HelpNote>
            You can have one active season at a time. The generated teams also show up in Manage
            Teams.
          </HelpNote>
        </>
      ),
    },
    {
      id: "advance",
      title: "Move the season along",
      keywords: "simulate next day advance play watch auto-simulate managed game",
      body: (
        <HelpList>
          <li>
            <strong>▶ Simulate Next Day</strong> plays every game on the next day of an all-autogen
            season.
          </li>
          <li>
            <strong>▶ Advance Season</strong> appears when you manage a team. It plays the other
            games up to your next one.
          </li>
          <li>
            For your game, choose <strong>▶ Play in Manager Mode</strong>, <strong>👁 Watch</strong>{" "}
            or <strong>⚡ Auto-simulate</strong>.
          </li>
          <li>
            Open <strong>Schedule</strong> to watch other games from the current day.
          </li>
        </HelpList>
      ),
    },
    {
      id: "leave",
      title: "Leaving a league game early",
      keywords: "quit lost progress save close",
      body: (
        <HelpNote tone="warn">
          League games don&apos;t save themselves partway. If you leave before the end, the game
          goes back to unplayed and you start it again.
        </HelpNote>
      ),
    },
    {
      id: "standings",
      title: "Standings and the champion",
      keywords: "W L PCT run differential winner playoffs tie table",
      body: (
        <HelpList>
          <li>The standings show wins, losses, winning percentage and run differential.</li>
          <li>Run differential is runs scored minus runs allowed.</li>
          <li>Tap a team to see its record, roster, tired pitchers and results.</li>
          <li>
            The best record wins the title. If teams are level, the better run differential wins.
            There are no playoffs.
          </li>
        </HelpList>
      ),
    },
    {
      id: "quick-results",
      title: "How simulated scores work",
      keywords: "auto simulated random strength player stats missing",
      body: (
        <p>
          Games you play or watch run the full simulation, so player stats matter. Games simulated
          in the background get a quick score that ignores the rosters, and they don&apos;t add to
          anyone&apos;s <HelpLink to="stats">player stats</HelpLink>.
        </p>
      ),
    },
  ],
  related: ["teams", "manager-mode", "stats"],
};
