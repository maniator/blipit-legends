import * as React from "react";

import { HelpLink, HelpList, HelpNote, HelpSteps } from "@feat/help/components/HelpBlocks";

import type { HelpTopic } from "../types";

export const gettingStarted: HelpTopic = {
  id: "getting-started",
  icon: "⚾",
  title: "Start here",
  summary: "Watch your first game in under a minute.",
  intro:
    "Pick two teams, press Play Ball! and watch. The game plays itself, pitch by pitch. You only step in if you want to.",
  sections: [
    {
      id: "first-game",
      title: "Play your first game",
      keywords: "begin new exhibition how",
      body: (
        <>
          <HelpSteps>
            <li>
              On the home screen, choose <strong>New Exhibition Game</strong>.
            </li>
            <li>
              Pick an <strong>Away team</strong> and a <strong>Home team</strong>. Two demo teams
              are ready for you, so there is nothing to build first.
            </li>
            <li>
              Under <strong>Manage a team?</strong> leave <strong>None — just watch</strong>, or
              pick a side to make the calls yourself.
            </li>
            <li>
              Press <strong>Play Ball!</strong>
            </li>
          </HelpSteps>
          <HelpNote>
            New to baseball? <HelpLink to="baseball-basics">Baseball in five minutes</HelpLink>{" "}
            covers everything you need to follow along.
          </HelpNote>
        </>
      ),
    },
    {
      id: "pace",
      title: "Pause or change the speed",
      keywords: "slow fast instant stop resume quicker",
      body: (
        <HelpList>
          <li>
            <strong>⏸</strong> pauses and <strong>▶</strong> resumes.
          </li>
          <li>
            The <strong>Speed</strong> slider has four steps: Slow, Normal, Fast and Instant.
          </li>
          <li>
            On every speed except Instant, the game waits for the announcer to finish talking.
          </li>
          <li>
            Instant plays with no delay between pitches. It still stops for your decisions in
            Manager Mode.
          </li>
        </HelpList>
      ),
    },
    {
      id: "sound",
      title: "Turn the sound up, down or off",
      keywords: "volume mute quiet audio voice music announcer",
      body: (
        <HelpList>
          <li>
            <strong>🔊</strong> is the play-by-play voice.
          </li>
          <li>
            <strong>🎵</strong> is the music, plus the chime that tells you a decision is waiting.
          </li>
          <li>Tap either icon to mute it. Tap again to bring back the level you had.</li>
        </HelpList>
      ),
    },
    {
      id: "ways-to-play",
      title: "Four ways to play",
      keywords: "modes options",
      body: (
        <HelpList>
          <li>
            <strong>Just watch.</strong> Sit back and follow a game.
          </li>
          <li>
            <strong>Manage a team.</strong> Decide when to steal, bunt or change pitchers in{" "}
            <HelpLink to="manager-mode">Manager Mode</HelpLink>.
          </li>
          <li>
            <strong>Build a team.</strong> Create players and set the batting order in{" "}
            <HelpLink to="teams">Teams and players</HelpLink>.
          </li>
          <li>
            <strong>Run a season.</strong> Eight teams, 14 games each and one champion in{" "}
            <HelpLink to="leagues">League Mode</HelpLink>.
          </li>
        </HelpList>
      ),
    },
    {
      id: "come-back",
      title: "Stop now and finish later",
      keywords: "quit leave continue resume close",
      body: (
        <p>
          Exhibition games save themselves as you play. To pick one up again, choose{" "}
          <strong>Load Saved Game</strong> on the home screen. Only a few games are kept, so read{" "}
          <HelpLink to="saves">Saves and backups</HelpLink> if one matters to you.
        </p>
      ),
    },
  ],
  related: ["baseball-basics", "game-screen", "manager-mode"],
};
