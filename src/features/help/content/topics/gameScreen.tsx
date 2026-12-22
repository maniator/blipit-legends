import * as React from "react";

import { HelpLink, HelpList, HelpNote, HelpTable } from "@feat/help/components/HelpBlocks";
import { ScoreboardDiagram } from "@feat/help/components/HelpDiagrams";

import type { HelpTopic } from "../types";

export const gameScreen: HelpTopic = {
  id: "game-screen",
  icon: "📺",
  title: "Reading the game screen",
  summary: "What the numbers, dots, bases and logs mean.",
  intro:
    "The score is at the top, the field shows who is on base, and the logs tell you what just happened.",
  sections: [
    {
      id: "scoreboard",
      title: "The scoreboard",
      keywords: "line score R H runs hits innings dots B S O balls strikes outs",
      body: (
        <>
          <ScoreboardDiagram />
          <HelpTable
            caption="Scoreboard key"
            columns={["You see", "It means"]}
            rows={[
              ["1 to 9", "Runs scored in each inning. The away team is on the top line."],
              ["R", "Runs: the score."],
              ["H", "Hits. Walks are not counted."],
              ["B dots", "Balls on this batter. A fourth one is a walk."],
              ["S dots", "Strikes on this batter. A third one is an out."],
              ["O dots", "Outs. A third one ends the half-inning."],
            ]}
          />
        </>
      ),
    },
    {
      id: "field",
      title: "The field",
      keywords: "bases pink color lit runner on",
      body: (
        <p>
          An empty base is bright pink. When a runner is on it, it turns dark blue. Home plate is
          always white.
        </p>
      ),
    },
    {
      id: "controls",
      title: "The controls",
      keywords: "buttons menu home saves question mark",
      body: (
        <HelpTable
          caption="Game controls"
          columns={["Control", "What it does"]}
          rows={[
            ["← Home", "Leaves the game. An exhibition game is saved first."],
            ["💾 Saves", "Save, load, export or import."],
            ["?", "Opens this help. The game waits while you read."],
            ["⏸ / ▶", "Pause and resume."],
            ["Speed", "Slow, Normal, Fast or Instant."],
            ["🔊 and 🎵", "Voice volume, and music and chime volume. Tap an icon to mute."],
            ["Manager Mode", "Take charge of a team, or hand it back."],
            ["⚙️ Decision Tuning", "Choose which decisions come up and how rival managers behave."],
          ]}
        />
      ),
    },
    {
      id: "batting-stats",
      title: "Batting stats",
      keywords: "player details career AB BB K RBI",
      body: (
        <HelpList>
          <li>
            Use the two team tabs to switch sides. <strong>▲</strong> is away and <strong>▼</strong>{" "}
            is home.
          </li>
          <li>
            Switch between <strong>This game</strong> and <strong>Career</strong>.
          </li>
          <li>Tap a player to see more, such as batting average and home runs.</li>
          <li>
            The game keeps going while you look. <HelpLink to="stats">Stats explained</HelpLink>{" "}
            says what each column means.
          </li>
        </HelpList>
      ),
    },
    {
      id: "logs",
      title: "Hit Log and Play-by-play",
      keywords: "history what happened announcer text",
      body: (
        <>
          <p>
            <strong>Hit Log</strong> lists the hits and walks for the team you picked.{" "}
            <strong>Play-by-play</strong> has every call from the announcer, newest first.
          </p>
          <HelpNote>Play-by-play starts closed. Press &ldquo;show&rdquo; to open it.</HelpNote>
        </>
      ),
    },
  ],
  related: ["baseball-basics", "manager-mode", "stats"],
};
