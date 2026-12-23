import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export const HeadingRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: ${({ theme }) => theme.fontSizes.label};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.letterSpacing.widest};
  color: ${({ theme }) => theme.colors.textSubdued};
  margin-top: ${({ theme }) => theme.spacing.md};
  margin-bottom: ${({ theme }) => theme.spacing.s6};
  padding-bottom: ${({ theme }) => theme.spacing.xs};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderLog};
  position: sticky;
  top: 0;
  background: ${({ theme }) => theme.colors.bgVoid};
  z-index: 1;
`;

export const Toggle = styled.button`
  position: relative;
  background: none;
  border: none;
  color: ${({ theme }) => theme.colors.textSecondaryLink};
  font-size: ${({ theme }) => theme.fontSizes.label};
  cursor: pointer;
  padding: 0 ${({ theme }) => theme.spacing.xxs};

  /* A thumb's 44 px around one line of text. */
  &::before {
    content: "";
    position: absolute;
    inset: -${({ theme }) => theme.spacing.lg} 0;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

export const Area = styled.div`
  /* Keeps the hidden words of its lines inside, or they would lengthen the page. */
  position: relative;
  overflow-y: auto;
  padding-right: ${({ theme }) => theme.spacing.sm};
  max-height: 300px;
  min-height: 60px;
  ${mq.mobile} {
    min-height: auto;
  }
`;

export const Line = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing.s6};
  align-items: baseline;
  font-size: ${({ theme }) => theme.fontSizes.label};
  padding: ${({ theme }) => theme.spacing.s3} ${({ theme }) => theme.spacing.s5};
  color: ${({ theme }) => theme.colors.textLight};
  ${mq.notMobile} {
    font-size: ${({ theme }) => theme.fontSizes.base};
  }
`;

export const Tag = styled.span<{ $big: boolean }>`
  flex: none;
  min-width: 28px;
  font-weight: bold;
  color: ${({ $big, theme }) => ($big ? theme.colors.accentPrimary : theme.colors.textScoreHeader)};
`;

export const Runs = styled.span`
  flex: none;
  color: ${({ theme }) => theme.colors.textDanger};
  font-size: ${({ theme }) => theme.fontSizes.sm};
`;

export const EmptyState = styled.div`
  color: ${({ theme }) => theme.colors.textDisabled};
  font-size: ${({ theme }) => theme.fontSizes.label};
  padding: ${({ theme }) => theme.spacing.s6} ${({ theme }) => theme.spacing.s5};
`;

export const Log = styled.div`
  font-size: ${({ theme }) => theme.fontSizes.label};
  padding: ${({ theme }) => theme.spacing.s3} ${({ theme }) => theme.spacing.s5};
  color: ${({ theme }) => theme.colors.textLight};
  ${mq.notMobile} {
    font-size: ${({ theme }) => theme.fontSizes.base};
  }
  ${mq.mobile} {
    font-size: ${({ theme }) => theme.fontSizes.sm};
  }
`;

export const GameSeed = styled.div`
  color: ${({ theme }) => theme.colors.textHint};
  font-size: ${({ theme }) => theme.fontSizes.label};
  padding: ${({ theme }) => theme.spacing.s6} ${({ theme }) => theme.spacing.s5};
`;
