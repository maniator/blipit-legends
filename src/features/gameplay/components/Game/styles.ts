import { mq } from "@shared/utils/mediaQueries";
import styled, { css } from "styled-components";

/**
 * Height of the fixed log panel on mobile.  Must stay in sync between
 * `LogPanel` (height) and `GameDiv` (padding-bottom) so the field area
 * is never obscured by the log. The substitution panel covers the same strip.
 */
export const MOBILE_LOG_HEIGHT = "33dvh";

/**
 * With the 3D picture, the page always scrolls below desktop size: browser bars can leave very
 * little height, and nothing may become unreachable. On phones the picture runs edge to edge.
 */
const broadcastFrame = css`
  ${mq.tablet} {
    height: auto;
    min-height: 100dvh;
    overflow: visible;
  }
  ${mq.mobile} {
    width: 100%;
    overflow-y: auto;
    border: 0;
    padding: 0 0 env(safe-area-inset-bottom);

    > :first-child {
      padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.sm};
    }
    > :last-child {
      flex: none;
      overflow: visible;
    }
    [data-testid="log-panel"] {
      position: static;
      height: auto;
      box-sizing: border-box;
      box-shadow: none;
    }
  }
  /* The picture comes first and the page controls follow it, so that it gets all the height. */
  ${mq.phoneLandscape} {
    width: 100%;
    border: 0;
    padding: 0;

    > :first-child {
      order: 1;
      padding: ${({ theme }) => theme.spacing.xs}
        max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-right))
        ${({ theme }) => theme.spacing.xs}
        max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-left));
    }
    > :last-child {
      order: 2;
    }
  }
`;

export const GameDiv = styled.main<{ $broadcast?: boolean }>`
  color: ${({ theme }) => theme.colors.textPrimary};
  display: flex;
  flex-direction: column;
  width: min(95vw, 1600px);
  border: 1px solid ${({ theme }) => theme.colors.borderGameError};
  padding: ${({ theme }) => theme.spacing.xxl};
  margin: 0 auto;

  ${mq.tablet} {
    height: 100dvh;
    overflow: hidden;
    padding: ${({ theme }) => theme.spacing.lg};

    /* Phones held sideways and other low screens: scroll, or an open panel ends out of reach. */
    ${mq.shortNotMobile} {
      height: auto;
      min-height: 100dvh;
      overflow: visible;
    }
  }

  ${mq.mobile} {
    height: 100dvh;
    /* Scrolls only when the controls and a waiting decision do not fit above the log. */
    overflow: hidden auto;
    overflow-anchor: none;
    padding: ${({ theme }) => theme.spacing.md} ${({ theme }) => theme.spacing.lg};
    padding-bottom: calc(${MOBILE_LOG_HEIGHT} + env(safe-area-inset-bottom));
  }

  ${({ $broadcast }) => $broadcast && broadcastFrame}
`;

export const GameBody = styled.div<{ $single?: boolean }>`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
  align-items: stretch;
  margin-top: ${({ theme }) => theme.spacing.s14};

  ${mq.desktop} {
    display: grid;
    grid-template-columns: ${({ $single }) => ($single ? "1fr" : "2.2fr 1fr")};
    gap: ${({ theme }) => theme.spacing.xl};
    align-items: stretch;
  }

  ${mq.tablet} {
    flex: 1;
    min-height: 0;
    margin-top: ${({ theme }) => theme.spacing.s10};
    gap: ${({ theme }) => theme.spacing.md};
  }

  ${mq.mobile} {
    flex: 1;
    min-height: 0;
    overflow: hidden;
    margin-top: ${({ theme }) => theme.spacing.sm};
    gap: 0;
  }
`;

export const FieldPanel = styled.div`
  min-width: 0;

  ${mq.mobile} {
    flex: 1;
    min-height: 0;
    display: flex;
    flex-direction: column;
  }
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
  overflow-y: auto;
  border-top: 1px solid ${({ theme }) => theme.colors.borderGameSection};
  padding-top: ${({ theme }) => theme.spacing.sm};

  ${mq.desktop} {
    border-top: none;
    border-left: 1px solid ${({ theme }) => theme.colors.borderGameSection};
    padding-left: ${({ theme }) => theme.spacing.lg};
    padding-top: 0;
  }

  ${mq.tablet} {
    flex: 1;
    min-height: 0;
    overflow-y: auto;
  }

  ${mq.mobile} {
    position: fixed;
    bottom: 0;
    left: 0;
    width: 100%;
    height: ${MOBILE_LOG_HEIGHT};
    overflow-y: auto;
    background: ${({ theme }) => theme.colors.bgVoid};
    border-top: 1px solid ${({ theme }) => theme.colors.borderLog};
    border-left: none;
    padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.lg};
    padding-bottom: env(safe-area-inset-bottom);
    box-shadow: 0 -6px 12px ${({ theme }) => theme.colors.shadowDark};
    z-index: 10;
  }
`;
