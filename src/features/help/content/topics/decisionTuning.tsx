import * as React from "react";

import {
  DEFAULT_MANAGER_DECISION_VALUES as DEFAULTS,
  STEAL_PCT_MAX,
  STEAL_PCT_MIN,
} from "@feat/gameplay/context/managerDecisionValues";
import { HelpLink, HelpList, HelpTable } from "@feat/help/components/HelpBlocks";

import type { HelpTopic } from "../types";

const onOff = (enabled: boolean): string => (enabled ? "On" : "Off");

export const decisionTuning: HelpTopic = {
  id: "decision-tuning",
  icon: "⚙️",
  title: "Decision Tuning",
  summary: "Choose which questions you get and how rivals manage.",
  intro:
    "Press ⚙️ Decision Tuning during a game to choose which decisions come up. The switches apply to both teams, not only yours.",
  sections: [
    {
      id: "settings",
      title: "What each setting does",
      keywords: "threshold slider default steal bunt ibb shift pinch hitter ai pitching",
      body: (
        <HelpTable
          caption="Decision Tuning settings"
          columns={["Setting", "What it does", "Default"]}
          rows={[
            [
              "Steal attempts",
              "Off means nobody ever tries to steal.",
              onOff(DEFAULTS.stealEnabled),
            ],
            [
              "Steal offer threshold",
              `How good the odds must be before you are asked (${STEAL_PCT_MIN}% to ${STEAL_PCT_MAX}%). Lower means more questions and more risk.`,
              `Above ${DEFAULTS.stealMinOfferPct}%`,
            ],
            [
              "AI steal threshold",
              "The same idea for teams you don't manage. It can't go higher than yours.",
              `Above ${DEFAULTS.aiStealThreshold}%`,
            ],
            [
              "Sacrifice bunt",
              "Allows bunts late in games that are tied or that the batting team is losing.",
              onOff(DEFAULTS.buntEnabled),
            ],
            [
              "Intentional walk (IBB)",
              "Allows free passes late in close games.",
              onOff(DEFAULTS.ibbEnabled),
            ],
            [
              "Pinch hitter",
              "Allows late bench bats with a runner on second or third.",
              onOff(DEFAULTS.pinchHitterEnabled),
            ],
            [
              "Defensive shift",
              "Allows the infield to shift. Off to match the 2023 MLB rule change. Turn it on for an older style.",
              onOff(DEFAULTS.defensiveShiftEnabled),
            ],
            [
              "AI pitching aggressiveness",
              "How soon rival managers pull a tired pitcher, from Old-school (slow) to Bullpen (quick).",
              "Modern",
            ],
          ]}
        />
      ),
    },
    {
      id: "recipes",
      title: "Quick recipes",
      keywords: "more less fewer how to",
      body: (
        <HelpList>
          <li>
            <strong>More steals:</strong> lower the steal offer threshold and use the Aggressive
            strategy.
          </li>
          <li>
            <strong>Fewer interruptions:</strong> raise the steal offer threshold and turn off
            sacrifice bunts.
          </li>
          <li>
            <strong>Old-time baseball:</strong> turn on the defensive shift and set AI pitching to
            Old-school.
          </li>
        </HelpList>
      ),
    },
    {
      id: "good-to-know",
      title: "Good to know",
      keywords: "reset saved mobile pause simulation style",
      body: (
        <HelpList>
          <li>
            Your settings stay on this device for the next game. Loading a save brings back the
            settings stored with it.
          </li>
          <li>On a phone, the game pauses while the panel is open.</li>
          <li>
            <strong>Reset to defaults</strong> puts everything back.
          </li>
          <li>
            In a league game you are only watching, the button says{" "}
            <strong>Simulation Style</strong> and shows the two AI sliders.
          </li>
          <li>
            The questions themselves are explained in{" "}
            <HelpLink to="manager-mode" section="questions">
              Manager Mode
            </HelpLink>
            .
          </li>
        </HelpList>
      ),
    },
  ],
  related: ["manager-mode", "rules"],
};
