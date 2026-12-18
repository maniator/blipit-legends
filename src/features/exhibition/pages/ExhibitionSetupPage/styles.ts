import {
  PageContainer as Container,
  PageHeader as Header,
} from "@shared/components/PageLayout/styles";
import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export { BackBtn } from "@shared/components/PageLayout/styles";

export const PageContainer = styled(Container)`
  ${mq.mobile} {
    padding-top: ${({ theme }) => theme.spacing.sm};
  }
`;

export const PageHeader = styled(Header)`
  ${mq.mobile} {
    margin-bottom: ${({ theme }) => theme.spacing.xs};
  }
`;

export const PageTitle = styled.h1`
  color: ${({ theme }) => theme.colors.accentPrimary};
  font-size: ${({ theme }) => theme.fontSizes.heading};
  margin: 0 0 ${({ theme }) => theme.spacing.xl};

  ${mq.mobile} {
    font-size: ${({ theme }) => theme.fontSizes.xxl};
    margin-bottom: ${({ theme }) => theme.spacing.sm};
  }
`;
