import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export { BackBtn, PageContainer, PageHeader } from "@shared/components/PageLayout/styles";

export const SetupForm = styled.form`
  ${mq.notMobile} {
    width: min(100%, 720px);
    background: ${({ theme }) => theme.colors.bgSurface};
    border: 1px solid ${({ theme }) => theme.colors.borderPanel};
    border-radius: ${({ theme }) => theme.radii.xl};
    padding: ${({ theme }) => theme.spacing.lg};
  }
  select,
  input[type="text"],
  button[type="submit"] {
    min-height: ${({ theme }) => theme.sizes.btnLg};
    border-radius: ${({ theme }) => theme.radii.lg};
  }
`;

export const PageTitle = styled.h1`
  color: ${({ theme }) => theme.colors.accentPrimary};
  font-size: ${({ theme }) => theme.fontSizes.heading};
  margin: 0 0 ${({ theme }) => theme.spacing.xl};

  ${mq.mobile} {
    font-size: ${({ theme }) => theme.fontSizes.xxl};
    margin-bottom: ${({ theme }) => theme.spacing.lg};
  }
`;

/** One row, so that Play Ball stays as near as it can on a small phone. */
export const TimeChoices = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing.xl};

  & > label {
    min-height: ${({ theme }) => theme.sizes.btnLg};
  }
`;
