import * as React from "react";

import { HelpLink, HelpList } from "@feat/help/components/HelpBlocks";

import type { HelpTopic } from "../types";

export const troubleshooting: HelpTopic = {
  id: "troubleshooting",
  icon: "🛟",
  title: "Fix a problem",
  summary: "No sound, a failed import, playing offline and bugs.",
  intro: "Find what is going wrong below. If it isn't here, send a report.",
  sections: [
    {
      id: "sound",
      title: "There is no sound",
      keywords: "audio silent mute voice quiet speech music",
      body: (
        <HelpList>
          <li>Check that neither icon shows 🔇. Tap it to unmute.</li>
          <li>Tap anywhere on the page. Browsers block sound until you do.</li>
          <li>On an iPhone, check the silent switch and the volume.</li>
          <li>
            The announcer uses your device&apos;s own voices, so it sounds different on each one.
          </li>
        </HelpList>
      ),
    },
    {
      id: "notifications",
      title: "Notifications don't arrive",
      keywords: "blocked permission alert bell",
      body: (
        <HelpList>
          <li>They only appear while the game is in the background and Manager Mode is on.</li>
          <li>
            If the badge says <strong>🔕 blocked</strong>, allow notifications for this site in your
            browser&apos;s settings, then reload.
          </li>
        </HelpList>
      ),
    },
    {
      id: "import",
      title: "An import doesn't work",
      keywords: "error file json missing teams failed invalid",
      body: (
        <HelpList>
          <li>
            If it says teams are missing, import those teams in <strong>Manage Teams</strong> first,
            then try the save again.
          </li>
          <li>Use the file exactly as it was exported. Edited files are turned away.</li>
          <li>
            A single player can&apos;t be imported if they are already on another of your teams.
          </li>
        </HelpList>
      ),
    },
    {
      id: "start",
      title: "Play Ball! won't start a game",
      keywords: "error cannot start validation starting pitcher",
      body: (
        <HelpList>
          <li>Pick two different teams.</li>
          <li>
            Each team needs a full lineup and a pitcher. If you manage one, it also needs a{" "}
            <HelpLink to="teams" section="pitchers">
              starting pitcher
            </HelpLink>
            .
          </li>
        </HelpList>
      ),
    },
    {
      id: "install",
      title: "Install it, or play offline",
      keywords: "app phone home screen download internet pwa update",
      body: (
        <HelpList>
          <li>
            <strong>On an iPhone or iPad:</strong> open it in Safari, tap Share, then{" "}
            <strong>Add to Home Screen</strong>.
          </li>
          <li>
            <strong>On Android or a computer:</strong> look for <strong>Install</strong> or{" "}
            <strong>Add to Home screen</strong> in the browser&apos;s menu.
          </li>
          <li>After you have opened it once online, the app is stored for offline use.</li>
          <li>
            When a new version is ready, a banner offers <strong>🔄 Reload app</strong>.
          </li>
        </HelpList>
      ),
    },
    {
      id: "report",
      title: "Report a bug",
      keywords: "contact email github issue support feedback",
      body: (
        <p>
          Go to the home screen and choose <strong>Contact / Report Bug</strong> to send an email or
          open a GitHub issue. Say what you were doing. For a strange play, export the save and add
          it.
        </p>
      ),
    },
  ],
  related: ["saves", "getting-started"],
};
