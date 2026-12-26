import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export const List = styled.dl`
  display: grid;
  grid-template-columns: max-content 1fr;
  gap: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.md};
  margin: 0;
  padding: ${({ theme }) => theme.spacing.s3} ${({ theme }) => theme.spacing.s5};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textLight};
  ${mq.notMobile} {
    font-size: ${({ theme }) => theme.fontSizes.base};
  }
`;

export const Spot = styled.dt`
  color: ${({ theme }) => theme.colors.textMuted};
`;

export const Person = styled.dd`
  margin: 0;
`;
