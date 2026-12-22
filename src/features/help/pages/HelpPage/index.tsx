import * as React from "react";

import HelpBrowser from "@feat/help/components/HelpBrowser";
import { HELP_TOPICS, isHelpTopicId } from "@feat/help/content";
import { useLocation, useNavigate, useParams } from "react-router";

import { BackBtn, HelpContainer, PageHeader } from "./styles";

/** The help at `/help`, with one address per topic: `/help/saves`, `/help/saves#limit`. */
const HelpPage: React.FunctionComponent = () => {
  const navigate = useNavigate();
  const { hash, key } = useLocation();
  const { topicId: topicParam } = useParams();
  // Outlives the topic pages, which share this route, so Back from an answer shows the results.
  const [query, setQuery] = React.useState("");

  const topicId = isHelpTopicId(topicParam) ? topicParam : undefined;
  const pageTitle = topicId ? HELP_TOPICS[topicId].title : "How to Play";

  React.useEffect(() => {
    const previousTitle = document.title;
    document.title = `${pageTitle} | BlipIt Legends help`;
    return () => {
      document.title = previousTitle;
    };
  }, [pageTitle]);

  return (
    <HelpContainer data-testid="help-page">
      <PageHeader>
        <BackBtn
          type="button"
          onClick={() => navigate(topicParam ? "/help" : "/")}
          data-testid="help-page-back-button"
        >
          {topicParam ? "← All help topics" : "← Back to Home"}
        </BackBtn>
      </PageHeader>
      <HelpBrowser
        location={{ topicId, sectionId: hash.slice(1) || undefined }}
        visitKey={key}
        query={query}
        onQueryChange={setQuery}
        notFound={topicParam !== undefined && topicId === undefined}
      />
    </HelpContainer>
  );
};

export default HelpPage;
