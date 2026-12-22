import * as React from "react";

import { DECISION_TIMEOUT_SEC } from "@feat/gameplay/components/DecisionPanel/constants";
import {
  HelpLink,
  HelpList,
  HelpNote,
  HelpSteps,
  HelpTable,
} from "@feat/help/components/HelpBlocks";

import type { HelpTopic } from "../types";

export const managerMode: HelpTopic = {
  id: "manager-mode",
  icon: "📋",
  title: "Manager Mode",
  summary: "What each question means and when to say yes.",
  intro: `Pick a team and the game asks you at key moments. You have ${DECISION_TIMEOUT_SEC} seconds to answer. If you don't, the game carries on with a normal pitch.`,
  sections: [
    {
      id: "questions",
      title: "What each question means",
      keywords:
        "decision prompt steal bunt walk ibb pinch hitter shift 3-0 0-2 take swing protect asking",
      body: (
        <>
          <HelpTable
            caption="Manager decisions"
            columns={["Question", "When it comes up", "What a yes does"]}
            rows={[
              [
                "Steal attempt?",
                "Fewer than two outs, the next base is open and the odds are good enough.",
                "The runner goes for it. The odds are shown. If caught, you lose the runner and gain an out.",
              ],
              [
                "Sacrifice bunt?",
                "Sixth inning on, fewer than two outs, early in the count, tied or behind by one or two, with a runner on first or second.",
                "You usually give up an out to move runners up. It can also go wrong.",
              ],
              [
                "Count is 3-0. Take or swing?",
                "Three balls and no strikes.",
                "Take lets the next pitch go by. Swing away always swings.",
              ],
              [
                "Count is 0-2. Protect or normal swing?",
                "Two strikes and no balls.",
                "Protect makes the batter swing more often, so fewer strikeouts come from watching strike three.",
              ],
              [
                "Pinch hitter?",
                "Seventh inning on, fewer than two outs, a runner on second or third, before the first pitch.",
                "A bench player bats instead, and the player who leaves can't come back. With an empty bench, you pick a batting style instead.",
              ],
              [
                "Intentional walk?",
                "Seventh inning on, two outs, first base open, a runner on second or third, in a close game.",
                "The batter goes to first base for free.",
              ],
              [
                "Deploy defensive shift?",
                "Once per half-inning while your team is in the field. Off unless you turn it on in Decision Tuning.",
                "More ground balls become outs for the rest of the half-inning.",
              ],
            ]}
          />
          <HelpNote>
            Batting questions come at most once per batter. After you answer or skip, that batter
            finishes without another one.
          </HelpNote>
        </>
      ),
    },
    {
      id: "turn-on",
      title: "Turn it on",
      keywords: "enable start checkbox team pick",
      body: (
        <HelpSteps>
          <li>
            Pick a side under <strong>Manage a team?</strong> before the game, or tick{" "}
            <strong>Manager Mode</strong> during it.
          </li>
          <li>
            Check that <strong>Team</strong> shows the side you want.
          </li>
          <li>
            Choose a <strong>Strategy</strong>, or leave it on Balanced.
          </li>
        </HelpSteps>
      ),
    },
    {
      id: "strategy",
      title: "Pick a strategy",
      keywords: "balanced aggressive patient contact power style",
      body: (
        <>
          <p>Your strategy shapes how your hitters and runners play. Change it at any time.</p>
          <HelpTable
            caption="Strategies"
            columns={["Strategy", "Good for", "The catch"]}
            rows={[
              ["Balanced", "A sensible default for any situation.", "No special strengths."],
              [
                "Aggressive",
                "More swings, steals and extra bases, and slightly more home runs.",
                "Fewer walks.",
              ],
              [
                "Patient",
                "Fewer swings and more walks.",
                "Slightly less power, slower on the bases, and no steal questions.",
              ],
              [
                "Contact",
                "Better odds of bunting for a hit, and a little more running.",
                "Fewer home runs.",
              ],
              ["Power", "The most home runs.", "Less running, and no steal questions."],
            ]}
          />
        </>
      ),
    },
    {
      id: "substitutions",
      title: "Change pitchers and hitters",
      keywords: "substitution sub bench bullpen reliever tired fatigue BF pitching change",
      body: (
        <>
          <HelpList>
            <li>
              Press <strong>🔄 Substitution</strong> at any time to swap in a bench player or a new
              pitcher.
            </li>
            <li>A player who comes out can&apos;t go back in.</li>
            <li>Only relief pitchers can come in during a game.</li>
            <li>
              <strong>BF</strong> is how many batters your pitcher has faced. A{" "}
              <strong>⚠ tired</strong> mark is a good time to think about a change.
            </li>
            <li>
              Tired pitchers throw more balls and give up harder hits. Pitchers with high Stamina
              last longer.
            </li>
          </HelpList>
          <HelpNote>
            Lefties hit better against right-handed pitchers, and righties against left-handed ones.
            Use that when you pick a pinch hitter.
          </HelpNote>
        </>
      ),
    },
    {
      id: "notifications",
      title: "Get a nudge when you look away",
      keywords: "notification alert chime bell blocked background tab",
      body: (
        <HelpList>
          <li>A chime plays for each decision. Its volume follows the 🎵 slider.</li>
          <li>
            If you allow notifications, you also get one when the game is in a background tab. Some
            browsers let you answer from the notification.
          </li>
          <li>
            The badge shows <strong>🔔 on</strong>, <strong>🔔 click to enable</strong> or{" "}
            <strong>🔕 blocked</strong>. If it is blocked, see{" "}
            <HelpLink to="troubleshooting" section="notifications">
              how to unblock it
            </HelpLink>
            .
          </li>
        </HelpList>
      ),
    },
    {
      id: "more-time",
      title: "Too many questions, or too few?",
      keywords: "timer seconds never asked annoying frequency",
      body: (
        <p>
          <HelpLink to="decision-tuning">Decision Tuning</HelpLink> turns most kinds of question on
          or off. The 3-0 and 0-2 questions always come up. Pausing the game or opening this help
          stops the clock, so you can take your time.
        </p>
      ),
    },
  ],
  related: ["decision-tuning", "teams", "glossary"],
};
