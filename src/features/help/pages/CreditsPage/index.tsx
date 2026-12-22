import * as React from "react";

import { useBackFromHelp } from "@feat/help/hooks/useBackFromHelp";

import { CREDITS } from "./credits";
import {
  BackBtn,
  Copy,
  Detail,
  ExternalLink,
  Group,
  GroupTitle,
  Items,
  Links,
  Name,
  PageContainer,
  PageHeader,
  PageTitle,
} from "./styles";

/** The people whose work is in the game, and the licenses they share it under. */
const CreditsPage: React.FunctionComponent = () => {
  const handleBack = useBackFromHelp("/help");
  return (
    <PageContainer data-testid="credits-page">
      <PageHeader>
        <BackBtn type="button" onClick={handleBack} aria-label="Go back to help">
          ← Back
        </BackBtn>
      </PageHeader>
      <PageTitle>Credits</PageTitle>
      <Copy>
        The game is made by Naftali Lubin and shared under the GPL 3.0 license. It is built with
        work that these people generously share with everyone.
      </Copy>
      {CREDITS.map(({ title, items }) => (
        <Group key={title}>
          <GroupTitle>{title}</GroupTitle>
          <Items>
            {items.map(({ what, by, license, source, licenseUrl }) => (
              <React.Fragment key={what}>
                <Name>{what}</Name>
                <Detail>
                  {by}
                  <Links>
                    <ExternalLink
                      href={source}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`Source: ${what}`}
                    >
                      Source
                    </ExternalLink>
                    <ExternalLink
                      href={licenseUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${license}: ${what}`}
                    >
                      {license}
                    </ExternalLink>
                  </Links>
                </Detail>
              </React.Fragment>
            ))}
          </Items>
        </Group>
      ))}
    </PageContainer>
  );
};

export default CreditsPage;
