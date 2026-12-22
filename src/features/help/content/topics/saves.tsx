import * as React from "react";

import { HelpList, HelpNote, HelpSteps, HelpTable } from "@feat/help/components/HelpBlocks";
import { MAX_SAVES } from "@feat/saves/storage/saveLimits";

import type { HelpTopic } from "../types";

export const saves: HelpTopic = {
  id: "saves",
  icon: "💾",
  title: "Saves and backups",
  summary: "Where games are kept, and how not to lose one.",
  intro: `Exhibition games save themselves, but only ${MAX_SAVES} are kept. Export any game you want to keep for good.`,
  sections: [
    {
      id: "limit",
      title: "Where did my save go?",
      keywords: "lost missing deleted gone disappeared limit three vanish",
      body: (
        <>
          <HelpNote tone="warn">
            Only {MAX_SAVES} saves are kept. Starting another exhibition game, or pressing{" "}
            <strong>Save current game</strong>, removes the one you haven&apos;t played for longest,
            without asking.
          </HelpNote>
          <p>Other reasons a save might not be there:</p>
          <HelpList>
            <li>
              You are in a different browser, on another device, or in a private window. Saves
              don&apos;t travel between them.
            </li>
            <li>The browser&apos;s site data was cleared.</li>
            <li>It was a league game. Those don&apos;t save themselves partway.</li>
          </HelpList>
          <p>A removed save can only come back from a file you exported.</p>
        </>
      ),
    },
    {
      id: "when",
      title: "When games are saved",
      keywords: "autosave automatic manual update save current",
      body: (
        <HelpList>
          <li>
            An exhibition game is saved when it starts, after each half-inning, when it ends and
            when you go to another screen in the app.
          </li>
          <li>If you close the tab, you could lose the current half-inning.</li>
          <li>
            In a game, <strong>💾 Saves</strong> then <strong>Save current game</strong> makes a
            separate copy. It counts toward the {MAX_SAVES}, so it can push out an older one.
          </li>
        </HelpList>
      ),
    },
    {
      id: "backup",
      title: "Back up, or move to another device",
      keywords: "export import transfer phone computer file copy restore new device",
      body: (
        <>
          <HelpTable
            caption="What to export"
            columns={["To keep", "Where", "Press"]}
            rows={[
              ["Your teams", "Manage Teams", "↓ Export All Teams"],
              ["A game", "Load Saved Game, or 💾 Saves in a game", "Export"],
              ["Career stats", "💾 Saves in a game", "Export history"],
            ]}
          />
          <p>To bring everything back:</p>
          <HelpSteps>
            <li>
              <strong>Import your teams first.</strong> Saves and career stats don&apos;t include
              them.
            </li>
            <li>Then import the saved game, or the career history.</li>
          </HelpSteps>
          <p>Seasons can&apos;t be exported.</p>
        </>
      ),
    },
    {
      id: "where",
      title: "Where everything is stored",
      keywords: "account cloud privacy login sync browser data",
      body: (
        <p>
          Teams, saves, seasons and stats live only in this browser, on this device. There is no
          account to sign in to and nothing to sync. Clearing the site&apos;s data erases all of it.
        </p>
      ),
    },
  ],
  related: ["troubleshooting", "teams", "leagues"],
};
