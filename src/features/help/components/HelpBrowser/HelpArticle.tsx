import * as React from "react";

import { HELP_TOPICS } from "@feat/help/content";
import type { HelpTopic } from "@feat/help/content/types";

import { Chip, ChipRow, GroupTitle, Intro, PageHeading, Section, SectionHeading } from "./styles";

/** Below this a page is short enough to scan without a list of its sections. */
const MIN_SECTIONS_FOR_CONTENTS = 4;

type Props = { topic: HelpTopic; inDialog: boolean };

const HelpArticle: React.FunctionComponent<Props> = ({ topic, inDialog }) => {
  const sectionTag = inDialog ? "h4" : "h2";
  return (
    <article data-testid={`help-topic-${topic.id}`}>
      <PageHeading as={inDialog ? "h3" : "h1"} tabIndex={-1} data-help-heading>
        <span aria-hidden="true">{topic.icon}</span> {topic.title}
      </PageHeading>
      <Intro>{topic.intro}</Intro>

      {topic.sections.length >= MIN_SECTIONS_FOR_CONTENTS && (
        <nav aria-label="On this page">
          <ChipRow>
            {topic.sections.map((section) => (
              <li key={section.id}>
                <Chip to={topic.id} section={section.id}>
                  {section.title}
                </Chip>
              </li>
            ))}
          </ChipRow>
        </nav>
      )}

      {topic.sections.map((section) => (
        <Section key={section.id}>
          <SectionHeading as={sectionTag} tabIndex={-1} data-help-section={section.id}>
            {section.title}
          </SectionHeading>
          {section.body}
        </Section>
      ))}

      <nav aria-label="Related help">
        <GroupTitle as={sectionTag}>Read next</GroupTitle>
        <ChipRow>
          {topic.related.map((id) => (
            <li key={id}>
              <Chip to={id}>{HELP_TOPICS[id].title}</Chip>
            </li>
          ))}
        </ChipRow>
      </nav>
    </article>
  );
};

export default HelpArticle;
