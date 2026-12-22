import type * as React from "react";

export const HELP_TOPIC_IDS = [
  "getting-started",
  "baseball-basics",
  "game-screen",
  "manager-mode",
  "decision-tuning",
  "teams",
  "leagues",
  "saves",
  "stats",
  "rules",
  "glossary",
  "troubleshooting",
] as const;

export type HelpTopicId = (typeof HELP_TOPIC_IDS)[number];

export interface HelpSection {
  /** Anchor inside the topic, so `/help/saves#limit` opens on this section. */
  id: string;
  title: string;
  /** Words a player might search for that the text itself does not use. */
  keywords?: string;
  body: React.ReactNode;
}

export interface HelpTopic {
  id: HelpTopicId;
  icon: string;
  title: string;
  /** One line on the topic card. */
  summary: string;
  /** The short answer that opens the page. */
  intro: string;
  sections: HelpSection[];
  related: HelpTopicId[];
}

/** A place in the help: the home page when `topicId` is missing. */
export interface HelpLocation {
  topicId?: HelpTopicId;
  sectionId?: string;
}
