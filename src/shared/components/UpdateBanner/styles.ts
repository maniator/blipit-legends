import { FixedBottomBanner } from "@shared/components/FixedBottomBanner/styles";
import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export const Banner = styled(FixedBottomBanner)`
  z-index: 9998;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.md};
  max-height: 70dvh;
  overflow-y: auto;

  ${mq.mobile} {
    flex-direction: column;
    align-items: stretch;
    gap: ${({ theme }) => theme.spacing.sm};
    overflow: hidden;
  }
`;

export const Message = styled.div`
  flex: 1;
  line-height: 1.4;

  /* Large text scrolls here, and the two buttons below it stay in view. */
  ${mq.mobile} {
    min-height: 0;
    overflow-y: auto;
  }
`;

export const Title = styled.strong`
  display: block;
  font-size: ${({ theme }) => theme.fontSizes.md};
`;

export const Lines = styled.ul`
  margin: ${({ theme }) => theme.spacing.xs} 0;
  padding-left: 1.25em;
`;

export const Note = styled.p`
  margin: 0;
  color: ${({ theme }) => theme.colors.textMuted};
`;

export const Problem = styled.p`
  margin: ${({ theme }) => theme.spacing.xs} 0 0;
  font-weight: bold;
`;

export const AllChanges = styled.a`
  display: inline-flex;
  align-items: center;
  color: ${({ theme }) => theme.colors.textLink};
  text-underline-offset: 2px;

  ${mq.mobile} {
    min-height: ${({ theme }) => theme.sizes.btnLg};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

export const Actions = styled.div`
  display: flex;
  /* With large text they go below each other. */
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm};
  align-items: center;
  flex-shrink: 0;
`;

const ActionButton = styled.button`
  flex: 1 0 auto;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: 0 ${({ theme }) => theme.spacing.lg};
  border-radius: ${({ theme }) => theme.radii.sm};
  font-size: ${({ theme }) => theme.fontSizes.base};
  white-space: nowrap;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

export const LaterButton = styled(ActionButton)`
  background: none;
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  color: ${({ theme }) => theme.colors.textBody};

  &:hover {
    border-color: ${({ theme }) => theme.colors.textSecondaryLink};
    color: ${({ theme }) => theme.colors.textPrimary};
  }
`;

export const UpdateNowButton = styled(ActionButton)`
  background: ${({ theme }) => theme.colors.btnActionBg};
  border: none;
  color: ${({ theme }) => theme.colors.bgVoid};
  font-weight: bold;

  &:hover {
    background: ${({ theme }) => theme.colors.btnActionBgHover};
  }
`;
