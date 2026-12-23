import type { DecisionType } from "@feat/gameplay/context/decisionTypes";

/** The help is a separate static site (`help-site/`), served from the same address as the app. */
export const HELP_HOME = "/help/";

/** Every release and what is new in it, made from CHANGELOG.md. */
export const WHATS_NEW = "/help/whats-new/";

/** The heading in `help-site/src/content/docs/manager-mode.mdx` that explains each question. */
const DECISION_HEADINGS: Record<DecisionType["kind"], string> = {
  steal: "steal-attempt",
  bunt: "sacrifice-bunt",
  count30: "count-is-3-0-take-or-swing",
  count02: "count-is-0-2-protect-or-normal-swing",
  pinch_hitter: "pinch-hitter",
  ibb: "issue-an-intentional-walk",
  ibb_or_steal: "issue-an-intentional-walk",
  defensive_shift: "what-each-question-means",
};

export const decisionHelp = (kind: DecisionType["kind"]): string =>
  `/help/manager-mode/#${DECISION_HEADINGS[kind]}`;

/** Every help address the app opens. `scripts/check-help-links.mjs` checks that they exist. */
export const HELP_ADDRESSES = [
  HELP_HOME,
  WHATS_NEW,
  ...(Object.keys(DECISION_HEADINGS) as DecisionType["kind"][]).map(decisionHelp),
];

/** Name of the frame in the game's help window, by which a help page knows it is in there. */
export const HELP_FRAME_NAME = "blipit-help";

/** Sent by a help page in the game's help window when the player presses Escape there. */
export const HELP_CLOSE_MESSAGE = "blipit-help-close";
