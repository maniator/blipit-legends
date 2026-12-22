import { mq } from "@shared/utils/mediaQueries";
import { Link } from "react-router";
import styled from "styled-components";

export { BackBtn, PageContainer, PageHeader } from "@shared/components/PageLayout/styles";

export const PageTitle = styled.h1`
  color: ${({ theme }) => theme.colors.accentPrimary};
  font-size: ${({ theme }) => theme.fontSizes.h2};
  margin: 0 0 ${({ theme }) => theme.spacing.lg};

  ${mq.mobile} {
    font-size: ${({ theme }) => theme.fontSizes.h3};
  }
`;

export const CreditsLink = styled(Link)`
  display: inline-block;
  margin-top: ${({ theme }) => theme.spacing.lg};
  padding: ${({ theme }) => theme.spacing.sm} 0;
  color: ${({ theme }) => theme.colors.textLink};

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;
