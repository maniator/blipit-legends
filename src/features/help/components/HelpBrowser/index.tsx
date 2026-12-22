import * as React from "react";

import { HELP_TOPICS } from "@feat/help/content";
import { HELP_TOPIC_IDS, type HelpLocation } from "@feat/help/content/types";

import HelpArticle from "./HelpArticle";
import HelpHome from "./HelpHome";
import { Layout, Sidebar, SidebarLink } from "./styles";

type Props = {
  location: HelpLocation;
  /** Changes on every move, so choosing the same section twice scrolls to it again. */
  visitKey: string | number;
  query: string;
  onQueryChange: (query: string) => void;
  /** The in-game dialog has its own title and no room for the sidebar. */
  inDialog?: boolean;
  notFound?: boolean;
};

/** Shows one help page. The `/help` route and the in-game dialog both use it. */
const HelpBrowser: React.FunctionComponent<Props> = ({
  location: { topicId, sectionId },
  visitKey,
  query,
  onQueryChange,
  inDialog = false,
  notFound = false,
}) => {
  const rootRef = React.useRef<HTMLDivElement>(null);
  const shownPageRef = React.useRef<string | null>(null);

  // Move to the new page's heading, so that it opens at the top and a screen reader reads it.
  // The first page keeps the browser's own focus unless it is a topic someone asked for.
  React.useEffect(() => {
    const isFirstPage = shownPageRef.current === null;
    const wasOnHome = shownPageRef.current === "";
    shownPageRef.current = topicId ?? "";
    if (!topicId && (isFirstPage || wasOnHome)) return;

    const root = rootRef.current;
    const section = sectionId
      ? root?.querySelector<HTMLElement>(`[data-help-section="${CSS.escape(sectionId)}"]`)
      : null;
    const target = section ?? root?.querySelector<HTMLElement>("[data-help-heading]");
    target?.focus({ preventScroll: true });
    // "end" on a heading near the top of the page scrolls all the way up.
    target?.scrollIntoView({ block: section ? "start" : "end" });
  }, [topicId, sectionId, visitKey]);

  if (!topicId) {
    return (
      <Layout ref={rootRef} $withSidebar={false}>
        <HelpHome
          inDialog={inDialog}
          query={query}
          onQueryChange={onQueryChange}
          notFound={notFound}
        />
      </Layout>
    );
  }

  return (
    <Layout ref={rootRef} $withSidebar={!inDialog}>
      {!inDialog && (
        <Sidebar aria-label="Help topics" data-testid="help-sidebar">
          {HELP_TOPIC_IDS.map((id) => (
            <SidebarLink key={id} to={id} aria-current={id === topicId ? "page" : undefined}>
              {HELP_TOPICS[id].title}
            </SidebarLink>
          ))}
        </Sidebar>
      )}
      <HelpArticle topic={HELP_TOPICS[topicId]} inDialog={inDialog} />
    </Layout>
  );
};

export default HelpBrowser;
