import { MOBILE_FIELD } from "@feat/gameplay/components/Diamond/styles";
import { Controls, DecisionArea } from "@feat/gameplay/components/GameControls/styles";
import { mq } from "@shared/utils/mediaQueries";
import styled, { css } from "styled-components";

/**
 * Height of the fixed log panel on mobile.  Must stay in sync between
 * `LogPanel` (height) and `GameDiv` (padding-bottom) so the field area
 * is never obscured by the log. Phones lower than about 760px give some of it to the field and
 * the pause button.
 */
const MOBILE_LOG_HEIGHT = "clamp(27dvh, 66dvh - 250px, 33dvh)";

/** The notice of a new version covers the bottom, so everything in a game can move clear of it. */
const NOTICE = "var(--update-notice-height, 0px)";

/** On phones the log moves above the notice, and gives up most of the room for it. */
const MOBILE_LOG_ROOM = `max(${MOBILE_LOG_HEIGHT} - ${NOTICE}, min(${MOBILE_LOG_HEIGHT}, 120px))`;

/**
 * With the 3D picture, the page always scrolls below desktop size: browser bars can leave very
 * little height, and nothing may become unreachable. On phones the picture runs edge to edge.
 */
const broadcastFrame = css`
  ${mq.tablet} {
    height: auto;
    min-height: ${({ theme }) => theme.sizes.page};
    overflow: visible;

    [data-testid="log-panel"] {
      flex: 1 0 auto;
    }
  }
  ${mq.mobile} {
    width: 100%;
    overflow-y: auto;
    border: 0;
    padding: 0 0 calc(${NOTICE} + env(safe-area-inset-bottom));
    scroll-padding-bottom: ${NOTICE};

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
    padding: 0 0 ${NOTICE};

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

/** On phones the field comes before the controls, or a small one shows a game without its field. */
const classicFrame = css`
  ${mq.mobile} {
    /* A control that gets focus is scrolled clear of the stats over the bottom. */
    scroll-padding-bottom: calc(${MOBILE_LOG_HEIGHT} + 16px);

    > ${Controls}, > ${DecisionArea} {
      order: 1;
    }
  }
`;

export const GameDiv = styled.main<{ $broadcast?: boolean }>`
  color: ${({ theme }) => theme.colors.textPrimary};
  display: flex;
  flex-direction: column;
  width: min(95vw, 1600px);
  padding: ${({ theme }) => theme.spacing.md} ${({ theme }) => theme.spacing.xxl};
  padding-bottom: calc(${({ theme }) => theme.spacing.xxl} + ${NOTICE});
  margin: 0 auto;

  ${mq.tablet} {
    height: ${({ theme }) => theme.sizes.page};
    /* Scrolls when the controls, the field and the stats do not fit at once. */
    overflow: hidden auto;
    padding: ${({ theme }) => theme.spacing.lg};
    padding-bottom: calc(${({ theme }) => theme.spacing.lg} + ${NOTICE});
    scroll-padding-bottom: ${NOTICE};
  }

  ${mq.mobile} {
    height: ${({ theme }) => theme.sizes.page};
    overflow: hidden auto;
    overflow-anchor: none;
    padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.sm};
    padding-bottom: calc(${MOBILE_LOG_ROOM} + ${NOTICE} + env(safe-area-inset-bottom));
    scroll-padding-bottom: calc(${MOBILE_LOG_ROOM} + ${NOTICE});
  }

  ${({ $broadcast }) => ($broadcast ? broadcastFrame : classicFrame)}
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
    flex: 1 0 auto;
    margin-top: ${({ theme }) => theme.spacing.s10};
    gap: ${({ theme }) => theme.spacing.md};
  }

  ${mq.mobile} {
    flex: 1 0 auto;
    overflow: hidden;
    margin-top: ${({ theme }) => theme.spacing.sm};
    gap: 0;
  }
`;

export const FieldPanel = styled.div`
  min-width: 0;

  ${mq.mobile} {
    flex: 1;
    /* From the outfield down to home plate. */
    min-height: calc(${MOBILE_FIELD} * 1.08);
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

/**
 * One-time dismissible banner shown when a loaded save's steal threshold is
 * silently clamped to STEAL_PCT_MIN (65%).  Rendered inside GameInner so it
 * appears within the game view rather than as a full-page overlay.
 */
export const StealClampNotice = styled.div`
  position: fixed;
  top: var(--header-height, 0px);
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
    /* Takes the room that is left, but always enough to read. */
    flex: 1 0 240px;
    overflow-y: auto;

    /* On low windows all of it shows, and the page scrolls to it. */
    ${mq.shortNotMobile} {
      flex: none;
    }
  }

  ${mq.mobile} {
    position: fixed;
    bottom: ${NOTICE};
    left: 0;
    width: 100%;
    height: ${MOBILE_LOG_ROOM};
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
