import { expect, test } from "@playwright/test";

import {
  decisionPanel,
  decisionText,
  loadScenario,
  openIn,
  playOn,
  type Scenario,
  type View,
} from "../utils/broadcastManager";
import { SOFTWARE_3D } from "../utils/helpers";

test.use({ launchOptions: SOFTWARE_3D });
test.describe.configure({ timeout: 240_000 });

const runnerOn = (base: 0 | 1 | 2) => ({
  baseLayout: [0, 1, 2].map((index) => (index === base ? 1 : 0)),
  baseRunnerIds: [0, 1, 2].map((index) => (index === base ? "vis_b0" : null)),
});

const candidates = [
  { id: "vis_ph1", name: "J. Lee", position: "LF", contactMod: 10, powerMod: 0 },
  { id: "vis_ph2", name: "K. Patel", position: "DH", contactMod: 0, powerMod: 10 },
];

interface Case {
  name: string;
  scenario: Scenario;
  /** Every button, and what the play-by-play must say first when the answer is an action. */
  answers: Record<string, RegExp | null>;
}

const CASES: Case[] = [
  {
    name: "steal",
    scenario: {
      state: { ...runnerOn(0), pendingDecision: { kind: "steal", base: 0, successPct: 74 } },
    },
    answers: { "Yes, steal!": /steal/i, Skip: null },
  },
  {
    name: "bunt",
    scenario: { state: { outs: 0, pendingDecision: { kind: "bunt" } } },
    answers: { "Yes, bunt!": /bunt/i, Skip: null },
  },
  {
    name: "3-0 count",
    scenario: { state: { balls: 3, pendingDecision: { kind: "count30" } } },
    answers: { "Take (walk odds ↑)": null, "Swing away": null, Skip: null },
  },
  {
    name: "0-2 count",
    scenario: { state: { strikes: 2, pendingDecision: { kind: "count02" } } },
    answers: { "Protect (contact ↑)": null, "Normal swing": null, Skip: null },
  },
  {
    name: "intentional walk",
    scenario: { managedTeam: 1, state: { outs: 2, pendingDecision: { kind: "ibb" } } },
    answers: { "Yes, walk them": /intentional/i, Skip: null },
  },
  {
    name: "intentional walk or steal",
    scenario: {
      managedTeam: 1,
      state: { pendingDecision: { kind: "ibb_or_steal", base: 1, successPct: 81 } },
    },
    answers: {
      "Intentional Walk": /intentional/i,
      "Steal! (81%)": /steal/i,
      Skip: null,
    },
  },
  {
    name: "pinch hitter from the bench",
    scenario: {
      state: { pendingDecision: { kind: "pinch_hitter", teamIdx: 0, lineupIdx: 2, candidates } },
    },
    answers: { "Send up pinch hitter": /J\. Lee in for C\. Park/, Skip: null },
  },
  {
    name: "pinch hitter by strategy",
    scenario: {
      state: {
        pendingDecision: { kind: "pinch_hitter", teamIdx: 0, lineupIdx: 2, candidates: [] },
      },
    },
    answers: {
      Skip: null,
      Balanced: /balanced strategy/,
      Aggressive: /aggressive strategy/,
      Patient: /patient strategy/,
      Contact: /contact strategy/,
      Power: /power strategy/,
    },
  },
  {
    name: "defensive shift",
    scenario: { managedTeam: 1, state: { pendingDecision: { kind: "defensive_shift" } } },
    answers: {
      "Shift On": /Defensive shift on/,
      "Normal Alignment": null,
      Skip: null,
    },
  },
];

const LINES = 8;

test.describe("3D manager decisions match Classic", { tag: "@desktop-only" }, () => {
  for (const { name, scenario, answers } of CASES) {
    for (const [answer, outcome] of Object.entries(answers)) {
      test(`${name}: ${answer}`, async ({ browser }) => {
        const watch = async (view: View) => {
          const context = await browser.newContext();
          const page = await context.newPage();
          await openIn(page, view);
          await loadScenario(page, scenario);
          await expect(decisionPanel(page)).toBeVisible({ timeout: 30_000 });
          const asked = await decisionText(page);
          // A strategy's button also says what it does; its name is the part it is labelled by.
          const texts = await decisionPanel(page)
            .getByRole("button")
            .evaluateAll((all) =>
              all.map((button) => {
                const label = button.getAttribute("aria-labelledby");
                return (label && document.getElementById(label)?.textContent) || button.textContent;
              }),
            );
          // An icon in front of the words leaves a space.
          const buttons = texts.map((text) => text.trim());
          await decisionPanel(page).getByRole("button", { name: answer, exact: true }).click();
          const after = await playOn(page, LINES);
          await context.close();
          return { asked, buttons, ...after };
        };
        const [classic, broadcast] = await Promise.all([watch("classic"), watch("broadcast")]);
        expect(classic.buttons).toEqual(Object.keys(answers));
        if (outcome) expect(classic.lines[0]).toMatch(outcome);
        expect(broadcast).toEqual(classic);
      });
    }
  }
});
