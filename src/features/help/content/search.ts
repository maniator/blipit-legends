import * as React from "react";

import { HELP_TOPICS } from "./index";
import { HELP_TOPIC_IDS, type HelpSection, type HelpTopic } from "./types";

export interface HelpSearchResult {
  topic: HelpTopic;
  section: HelpSection;
  snippet: string;
}

const MAX_RESULTS = 12;
const SNIPPET_LENGTH = 110;

/** Question words that would otherwise hide good matches ("how do I steal"). */
const FILLER_WORDS = new Set(
  "a an and are can did do does for how i in is it me my of on or the to was what when where which who why with you your".split(
    " ",
  ),
);

/** Props of the help blocks that hold text outside `children`. */
const TEXT_PROPS = ["caption", "columns", "rows", "terms", "children"] as const;

/** Reads the plain text out of a section's JSX, so the text is written only once. */
export const nodeText = (node: React.ReactNode): string => {
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join(" ");
  if (!React.isValidElement<Record<string, React.ReactNode>>(node)) return "";
  return TEXT_PROPS.map((prop) => nodeText(node.props[prop])).join(" ");
};

const toWords = (text: string): string[] =>
  text
    .toLowerCase()
    .replace(/[’']/g, "")
    .split(/[^\p{L}\p{N}-]+/u)
    .filter(Boolean);

const collapse = (text: string): string =>
  text
    .replace(/\s+/g, " ")
    .replace(/ ([.,!?])/g, "$1")
    .trim();

interface IndexEntry {
  topic: HelpTopic;
  section: HelpSection;
  text: string;
  /** Word lists and what a match in each is worth. */
  fields: { words: string[]; weight: number }[];
}

let cachedIndex: IndexEntry[] | null = null;

const getIndex = (): IndexEntry[] => {
  cachedIndex ??= HELP_TOPIC_IDS.flatMap((id) => {
    const topic = HELP_TOPICS[id];
    return topic.sections.map((section) => {
      const text = collapse(nodeText(section.body));
      return {
        topic,
        section,
        text,
        fields: [
          { words: toWords(section.title), weight: 8 },
          { words: toWords(section.keywords ?? ""), weight: 5 },
          { words: toWords(topic.title), weight: 3 },
          { words: toWords(text), weight: 1 },
        ],
      };
    });
  });
  return cachedIndex;
};

const scoreWord = (entry: IndexEntry, word: string): number =>
  Math.max(
    0,
    ...entry.fields.map(({ words, weight }) => {
      if (words.includes(word)) return weight * 2;
      return words.some((candidate) => candidate.startsWith(word)) ? weight : 0;
    }),
  );

const makeSnippet = (text: string, words: string[]): string => {
  const lower = text.toLowerCase();
  const hits = words.map((word) => lower.indexOf(word)).filter((index) => index >= 0);
  const hit = hits.length > 0 ? Math.min(...hits) : 0;
  const start = hit < 40 ? 0 : text.lastIndexOf(" ", hit - 30) + 1;
  const end = start + SNIPPET_LENGTH;
  const cut = end >= text.length ? text.length : text.lastIndexOf(" ", end);
  return `${start > 0 ? "…" : ""}${text.slice(start, cut)}${cut < text.length ? "…" : ""}`;
};

/** Finds the sections that contain every meaningful word of the query, best match first. */
export const searchHelp = (query: string): HelpSearchResult[] => {
  const allWords = toWords(query);
  const meaningful = allWords.filter((word) => !FILLER_WORDS.has(word));
  const words = meaningful.length > 0 ? meaningful : allWords;
  if (words.length === 0) return [];

  return getIndex()
    .map((entry) => {
      const scores = words.map((word) => scoreWord(entry, word));
      const score = scores.includes(0) ? 0 : scores.reduce((sum, value) => sum + value, 0);
      return { entry, score };
    })
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, MAX_RESULTS)
    .map(({ entry: { topic, section, text } }) => ({
      topic,
      section,
      snippet: makeSnippet(text, words),
    }));
};
