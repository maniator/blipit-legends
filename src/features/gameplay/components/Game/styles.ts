import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

/** Both fields use document scrolling. The log follows the field on small screens. */
export const GameDiv = styled.main`
  color: ${({ theme }) => theme.colors.textPrimary};
  display: flex;
  flex-direction: column;
  width: min(95vw, 1600px);
  border: 1px solid ${({ theme }) => theme.colors.borderGameError};
  padding: ${({ theme }) => theme.spacing.xxl};
  margin: 0 auto;

  ${mq.tablet} {
    padding: ${({ theme }) => theme.spacing.lg};
    padding-bottom: calc(${({ theme }) => theme.spacing.lg} + env(safe-area-inset-bottom));
  }

  ${mq.mobile} {
    width: 100%;
    border: 0;
    padding: ${({ theme }) => theme.spacing.sm};
    padding-bottom: calc(${({ theme }) => theme.spacing.lg} + env(safe-area-inset-bottom));
  }
`;

export const GameBody = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
  align-items: stretch;
  margin-top: ${({ theme }) => theme.spacing.s14};

  ${mq.desktop} {
    display: grid;
    grid-template-columns: 2.2fr 1fr;
    gap: ${({ theme }) => theme.spacing.xl};
    align-items: stretch;
  }

  ${mq.tablet} {
    margin-top: ${({ theme }) => theme.spacing.s10};
  }

  ${mq.mobile} {
    margin-top: ${({ theme }) => theme.spacing.sm};
  }
`;

export const FieldPanel = styled.div`
  min-width: 0;
`;

export const LoadingScreen = styled.p`
  color: ${({ theme }) => theme.colors.textMuted};
  text-align: center;
  margin: ${({ theme }) => theme.spacing.s48} auto;
  font-family: monospace;
`;

export const DbResetNotice = styled.div`
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 9999;
  background: ${({ theme }) => theme.colors.bgWarn};
  color: ${({ theme }) => theme.colors.textPrimary};
  padding: ${({ theme }) => theme.spacing.s10} ${({ theme }) => theme.spacing.lg};
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.md};
  font-size: ${({ theme }) => theme.fontSizes.subLg};

  button {
    background: none;
    border: 1px solid ${({ theme }) => theme.colors.borderWhiteAlpha};
    color: ${({ theme }) => theme.colors.textPrimary};
    cursor: pointer;
    padding: ${({ theme }) => theme.spacing.xxs} ${({ theme }) => theme.spacing.sm};
    border-radius: ${({ theme }) => theme.radii.sm};
    font-size: ${({ theme }) => theme.fontSizes.bodyLg};
  }
`;

/**
 * One-time dismissible banner shown when a loaded save's steal threshold is
 * silently clamped to STEAL_PCT_MIN (65%).  Rendered inside GameInner so it
 * appears within the game view rather than as a full-page overlay.
 */
export const StealClampNotice = styled.div`
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  z-index: 9998;
  background: ${({ theme }) => theme.colors.bgWarn};
  color: ${({ theme }) => theme.colors.textPrimary};
  padding: ${({ theme }) => theme.spacing.s10} ${({ theme }) => theme.spacing.lg};
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.md};
  font-size: ${({ theme }) => theme.fontSizes.subLg};

  button {
    background: none;
    border: 1px solid ${({ theme }) => theme.colors.borderWhiteAlpha};
    color: ${({ theme }) => theme.colors.textPrimary};
    cursor: pointer;
    padding: ${({ theme }) => theme.spacing.xxs} ${({ theme }) => theme.spacing.sm};
    border-radius: ${({ theme }) => theme.radii.sm};
    font-size: ${({ theme }) => theme.fontSizes.bodyLg};
  }
`;

export const LogPanel = styled.div`
  min-width: 0;
  overflow-wrap: anywhere;
  border-top: 1px solid ${({ theme }) => theme.colors.borderGameSection};
  padding-top: ${({ theme }) => theme.spacing.sm};

  ${mq.desktop} {
    border-top: none;
    border-left: 1px solid ${({ theme }) => theme.colors.borderGameSection};
    padding-left: ${({ theme }) => theme.spacing.lg};
    padding-top: 0;
  }
`;
