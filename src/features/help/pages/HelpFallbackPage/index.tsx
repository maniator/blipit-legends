import * as React from "react";

import { HELP_HOME } from "@feat/help/helpAddress";
import { BackBtn, PageContainer, PageHeader } from "@shared/components/PageLayout/styles";
import { useLocation, useNavigate } from "react-router";

import { HelpHomeLink, Message } from "./styles";

/**
 * The help is a static site beside the app. The app only answers a `/help` address that has no
 * final slash, which it passes on, or one that is not a help page.
 */
const HelpFallbackPage: React.FunctionComponent = () => {
  const { pathname, search, hash } = useLocation();
  const navigate = useNavigate();
  const isPage = !pathname.endsWith("/");

  React.useEffect(() => {
    if (isPage) window.location.replace(`${pathname}/${search}${hash}`);
  }, [isPage, pathname, search, hash]);

  if (isPage) return null;
  return (
    <PageContainer data-testid="help-not-found">
      <PageHeader>
        <BackBtn type="button" onClick={() => navigate("/")}>
          ← Back to Home
        </BackBtn>
      </PageHeader>
      <Message role="alert">That help page doesn&apos;t exist.</Message>
      <HelpHomeLink href={HELP_HOME}>See all help topics</HelpHomeLink>
    </PageContainer>
  );
};

export default HelpFallbackPage;
