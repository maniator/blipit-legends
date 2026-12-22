import * as React from "react";

import { HITTER_STAT_CAP, PITCHER_STAT_CAP } from "@feat/customTeams/statBudget";
import {
  HelpLink,
  HelpList,
  HelpNote,
  HelpSteps,
  HelpTable,
} from "@feat/help/components/HelpBlocks";

import type { HelpTopic } from "../types";

export const teams: HelpTopic = {
  id: "teams",
  icon: "👥",
  title: "Teams and players",
  summary: "Build a team, spend stat points and share it.",
  intro:
    "Make your own teams in Manage Teams. A team ready to play has nine hitters, one for each position, and at least one starting pitcher.",
  sections: [
    {
      id: "create",
      title: "Create a team",
      keywords: "new custom make build generate random roster lineup bench",
      body: (
        <>
          <HelpSteps>
            <li>
              Choose <strong>Manage Teams</strong>, then <strong>+ Create New Team</strong>.
            </li>
            <li>
              Press <strong>✨ Generate Random</strong> for a full roster to start from. This
              replaces anything already in the form.
            </li>
            <li>Set the name, a 2 or 3 letter abbreviation and, if you like, a city.</li>
            <li>Rename players, set their stats and put the lineup in batting order.</li>
            <li>
              Press <strong>Save Team</strong>.
            </li>
          </HelpSteps>
          <HelpList>
            <li>The lineup needs exactly one each of C, 1B, 2B, 3B, SS, LF, CF, RF and DH.</li>
            <li>Add a relief pitcher too, or you will have nobody to bring in during a game.</li>
          </HelpList>
        </>
      ),
    },
    {
      id: "locked",
      title: "What you can't change later",
      keywords: "edit rename locked fixed disabled name stats permanent",
      body: (
        <>
          <HelpNote tone="warn">
            Once a team is saved, its name, abbreviation and city are fixed. So are its
            players&apos; names and main stats. Check them before you press Save Team.
          </HelpNote>
          <HelpList>
            <li>
              You can still change batting order, positions, batting and throwing hands and Stamina.
            </li>
            <li>You can add and remove players at any time.</li>
            <li>
              While a team is in an active <HelpLink to="leagues">season</HelpLink>, changes to its
              roster can&apos;t be saved.
            </li>
          </HelpList>
        </>
      ),
    },
    {
      id: "stats",
      title: "What each stat does",
      keywords:
        "contact power speed velocity control movement stamina durability cap points budget",
      body: (
        <>
          <p>
            Each stat runs from 0 to 100. A hitter&apos;s three stats can add up to{" "}
            {HITTER_STAT_CAP}. A pitcher&apos;s can add up to {PITCHER_STAT_CAP}.
          </p>
          <HelpTable
            caption="Player stats"
            columns={["Stat", "For", "Higher means"]}
            rows={[
              ["Contact", "Hitters", "Puts the ball in play more, and strikes out less."],
              ["Power", "Hitters", "More home runs and extra-base hits."],
              ["Speed", "Hitters", "Steals more bases, takes extra bases, beats double plays."],
              ["Velocity", "Pitchers", "Harder to hit well."],
              ["Control", "Pitchers", "More strikes, fewer walks."],
              ["Movement", "Pitchers", "Weaker contact and easier outs."],
              [
                "Stamina",
                "Everyone",
                "Stays sharp longer in a game. It doesn't use up points, and it is full again for the next game.",
              ],
            ]}
          />
          <HelpNote>
            A new player starts at 60 in every stat, which is over the limit. Lower something before
            you save.
          </HelpNote>
        </>
      ),
    },
    {
      id: "pitchers",
      title: "Starters and relievers",
      keywords: "SP RP swingman starting pitcher relief role error",
      body: (
        <HelpList>
          <li>
            <strong>SP</strong> can start a game. <strong>RP</strong> can come in during one.{" "}
            <strong>SP/RP</strong> can do both, and comes only with generated or imported pitchers.
          </li>
          <li>
            You need a starter to manage a team. Without one, <strong>Play Ball!</strong> shows an
            error. Use <strong>+ Add Pitcher</strong> to add one.
          </li>
        </HelpList>
      ),
    },
    {
      id: "share",
      title: "Share, copy or delete a team",
      keywords: "export import file text friend backup duplicate",
      body: (
        <HelpList>
          <li>
            <strong>Export</strong> saves one team to a file. <strong>↓ Export All Teams</strong>{" "}
            saves them all.
          </li>
          <li>
            <strong>↑ Import from File</strong> or <strong>↑ Import from Text</strong> brings them
            back, on this device or another.
          </li>
          <li>
            A team you already have is skipped. If only some of its players match yours, you are
            asked first.
          </li>
          <li>Deleting a team can&apos;t be undone. Export it first if you might want it back.</li>
        </HelpList>
      ),
    },
  ],
  related: ["stats", "leagues", "saves"],
};
