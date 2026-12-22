import * as React from "react";

import { HelpLink } from "@feat/help/components/HelpBlocks";
import { HELP_GROUPS, HELP_TOPICS } from "@feat/help/content";
import { searchHelp } from "@feat/help/content/search";
import type { HelpLocation } from "@feat/help/content/types";

import {
  Card,
  CardGrid,
  CardIcon,
  CardTitle,
  Chip,
  ChipRow,
  GroupTitle,
  Intro,
  PageHeading,
  Result,
  ResultList,
  SearchInput,
  SearchLabel,
} from "./styles";

/** The questions that bring most people here, answered in one tap. */
const SHORTCUTS: { label: string; to: Required<HelpLocation> | { topicId: "baseball-basics" } }[] =
  [
    { label: "New to baseball?", to: { topicId: "baseball-basics" } },
    {
      label: "What is the game asking me?",
      to: { topicId: "manager-mode", sectionId: "questions" },
    },
    { label: "Where did my save go?", to: { topicId: "saves", sectionId: "limit" } },
  ];

const TopicCards: React.FunctionComponent<{ inDialog: boolean }> = ({ inDialog }) => (
  <>
    <ChipRow aria-label="Common questions">
      {SHORTCUTS.map(({ label, to }) => (
        <li key={label}>
          <Chip to={to.topicId} section={"sectionId" in to ? to.sectionId : undefined}>
            {label}
          </Chip>
        </li>
      ))}
    </ChipRow>
    {HELP_GROUPS.map((group) => (
      <React.Fragment key={group.title}>
        <GroupTitle as={inDialog ? "h3" : "h2"}>{group.title}</GroupTitle>
        <CardGrid>
          {group.topicIds.map((id) => (
            <li key={id}>
              <Card to={id} data-testid={`help-card-${id}`}>
                <CardIcon aria-hidden="true">{HELP_TOPICS[id].icon}</CardIcon>
                <CardTitle>{HELP_TOPICS[id].title}</CardTitle>
                <span>{HELP_TOPICS[id].summary}</span>
              </Card>
            </li>
          ))}
        </CardGrid>
      </React.Fragment>
    ))}
  </>
);

const describeCount = (count: number): string => {
  if (count === 0) return "Nothing found.";
  return count === 1 ? "1 answer" : `${count} answers`;
};

type Props = {
  inDialog: boolean;
  query: string;
  onQueryChange: (query: string) => void;
  /** True when the address named a help page that doesn't exist. */
  notFound: boolean;
};

const HelpHome: React.FunctionComponent<Props> = ({ inDialog, query, onQueryChange, notFound }) => {
  const inputId = React.useId();
  const isSearching = query.trim() !== "";
  const results = React.useMemo(() => searchHelp(query), [query]);

  return (
    <div data-testid="help-home">
      {!inDialog && (
        <PageHeading tabIndex={-1} data-help-heading>
          <span aria-hidden="true">⚾</span> How to Play
        </PageHeading>
      )}
      {notFound && (
        <Intro role="alert">
          That help page doesn&apos;t exist. Try a search, or pick a topic.
        </Intro>
      )}
      {inDialog ? (
        <SearchLabel as="h3" id={`${inputId}-label`} tabIndex={-1} data-help-heading>
          Search the help
        </SearchLabel>
      ) : (
        <SearchLabel id={`${inputId}-label`} htmlFor={inputId}>
          Search the help
        </SearchLabel>
      )}
      <SearchInput
        id={inputId}
        type="search"
        value={query}
        onChange={(e) => onQueryChange(e.target.value)}
        placeholder="Try “steal” or “no sound”"
        autoComplete="off"
        data-testid="help-search"
        aria-labelledby={`${inputId}-label`}
      />
      <p role="status">{isSearching ? describeCount(results.length) : ""}</p>
      {!isSearching && <TopicCards inDialog={inDialog} />}
      {isSearching && results.length > 0 && (
        <ResultList>
          {results.map(({ topic, section, snippet }) => (
            <li key={`${topic.id}#${section.id}`}>
              <Result to={topic.id} section={section.id} data-testid="help-result">
                <CardTitle>{section.title}</CardTitle>
                <span>
                  <span aria-hidden="true">{topic.icon}</span> {topic.title}
                </span>
                <span>{snippet}</span>
              </Result>
            </li>
          ))}
        </ResultList>
      )}
      {isSearching && results.length === 0 && (
        <p>
          Try fewer words, look in the <HelpLink to="glossary">glossary</HelpLink>, or{" "}
          <HelpLink to="troubleshooting" section="report">
            ask us
          </HelpLink>
          .
        </p>
      )}
    </div>
  );
};

export default HelpHome;
