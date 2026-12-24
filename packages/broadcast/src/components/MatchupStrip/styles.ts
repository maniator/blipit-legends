import { mq } from "@shared/utils/mediaQueries";
import styled, { css } from "styled-components";

const shown = css`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  gap: ${({ theme }) => theme.spacing.md};
  /* Two lines of facts at most, so nothing below moves as they grow. */
  min-height: 68px;
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.sm};
  background: ${({ theme }) => theme.colors.bgSurface};
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: ${({ theme }) => theme.fontSizes.md};
  line-height: 1.25;
`;

/** Larger screens carry all of this inside the picture. */
export const Strip = styled.div`
  display: none;
  flex-shrink: 0;

  ${mq.mobile} {
    ${shown}
  }
  ${mq.phoneLandscape} {
    ${shown}
  }
`;

export const Player = styled.div`
  display: flex;
  flex-direction: column;
  min-width: 0;
  overflow-wrap: anywhere;
`;

export const Role = styled.span`
  color: ${({ theme }) => theme.colors.textScoreHeader};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: 700;
`;

export const Fact = styled.span`
  color: ${({ theme }) => theme.colors.textBody};
  font-size: ${({ theme }) => theme.fontSizes.base};
`;
