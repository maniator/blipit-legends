import * as React from "react";

import { HelpNavigateContext } from "@feat/help/components/HelpAnchor";
import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { HELP_GROUPS, HELP_TOPICS, isHelpTopicId } from "./index";
import { nodeText, searchHelp } from "./search";
import { HELP_TOPIC_IDS, type HelpLocation } from "./types";

const topics = HELP_TOPIC_IDS.map((id) => HELP_TOPICS[id]);
const topHit = (query: string): string | undefined => {
  const [first] = searchHelp(query);
  return first && `${first.topic.id}#${first.section.id}`;
};

describe("help content", () => {
  it("lists every topic exactly once on the help home", () => {
    const listed = HELP_GROUPS.flatMap((group) => group.topicIds);
    expect([...listed].sort()).toEqual([...HELP_TOPIC_IDS].sort());
  });

  it.each(topics)("$id is complete and its section ids are unique", (topic) => {
    expect(topic.related).not.toContain(topic.id);
    const ids = topic.sections.map((section) => section.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const section of topic.sections) {
      expect(nodeText(section.body).trim()).not.toBe("");
    }
  });

  it.each(topics)("links in $id lead to pages and sections that exist", (topic) => {
    const visited: HelpLocation[] = [];
    render(
      <HelpNavigateContext.Provider value={(to) => visited.push(to)}>
        {topic.sections.map((section) => (
          <React.Fragment key={section.id}>{section.body}</React.Fragment>
        ))}
      </HelpNavigateContext.Provider>,
    );
    const links = screen.queryAllByRole("button");
    links.forEach((link) => link.click());
    expect(visited).toHaveLength(links.length);
    for (const { topicId, sectionId } of visited) {
      expect(isHelpTopicId(topicId)).toBe(true);
      if (sectionId) {
        const ids = HELP_TOPICS[topicId!].sections.map((section) => section.id);
        expect(ids).toContain(sectionId);
      }
    }
  });
});

describe("searchHelp", () => {
  it.each([
    ["where did my save go", "saves#limit"],
    ["lost save", "saves#limit"],
    ["how do I mute", "getting-started#sound"],
    ["extra innings", "rules#extra-innings"],
    ["ERA", "stats#pitching"],
    ["report a bug", "troubleshooting#report"],
    ["change pitchers", "manager-mode#substitutions"],
    ["run differential", "leagues#standings"],
  ])("answers %j with %s", (query, expected) => {
    expect(topHit(query)).toBe(expected);
  });

  it("matches the start of a word, so results appear while typing", () => {
    expect(searchHelp("notif").map((r) => r.section.id)).toContain("notifications");
  });

  it("needs every word to match", () => {
    expect(searchHelp("steal zebra")).toEqual([]);
  });

  it("finds nothing for an empty query", () => {
    expect(searchHelp("  ")).toEqual([]);
  });

  it("copes with punctuation and symbols", () => {
    expect(() => searchHelp("3-0? (.*) \\")).not.toThrow();
    expect(searchHelp("3-0")[0].topic.id).toBe("manager-mode");
  });

  it("shows the matching words in the snippet", () => {
    const [{ snippet }] = searchHelp("shortstop");
    expect(snippet).toMatch(/shortstop/i);
    expect(snippet.length).toBeLessThan(160);
  });
});
