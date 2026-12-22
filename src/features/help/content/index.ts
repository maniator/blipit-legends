import { baseballBasics } from "./topics/baseballBasics";
import { decisionTuning } from "./topics/decisionTuning";
import { gameScreen } from "./topics/gameScreen";
import { gettingStarted } from "./topics/gettingStarted";
import { glossary } from "./topics/glossary";
import { leagues } from "./topics/leagues";
import { managerMode } from "./topics/managerMode";
import { rules } from "./topics/rules";
import { saves } from "./topics/saves";
import { stats } from "./topics/stats";
import { teams } from "./topics/teams";
import { troubleshooting } from "./topics/troubleshooting";
import { HELP_TOPIC_IDS, type HelpTopic, type HelpTopicId } from "./types";

export const HELP_TOPICS: Record<HelpTopicId, HelpTopic> = {
  "getting-started": gettingStarted,
  "baseball-basics": baseballBasics,
  "game-screen": gameScreen,
  "manager-mode": managerMode,
  "decision-tuning": decisionTuning,
  teams,
  leagues,
  saves,
  stats,
  rules,
  glossary,
  troubleshooting,
};

export const HELP_GROUPS: { title: string; topicIds: HelpTopicId[] }[] = [
  { title: "Watch a game", topicIds: ["getting-started", "baseball-basics", "game-screen"] },
  {
    title: "Take charge",
    topicIds: ["manager-mode", "decision-tuning", "teams", "leagues"],
  },
  { title: "Look something up", topicIds: ["stats", "rules", "glossary"] },
  { title: "Keep your games safe", topicIds: ["saves", "troubleshooting"] },
];

export const isHelpTopicId = (value: string | undefined): value is HelpTopicId =>
  (HELP_TOPIC_IDS as readonly string[]).includes(value ?? "");
