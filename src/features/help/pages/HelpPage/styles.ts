import { PageContainer } from "@shared/components/PageLayout/styles";
import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export { BackBtn, PageHeader } from "@shared/components/PageLayout/styles";

/** Wider than other pages on a desktop, to fit the topic list beside the text. */
export const HelpContainer = styled(PageContainer)`
  ${mq.desktop} {
    max-width: 1000px;
  }
`;
