/**
 * Shared styled-components for full-page route screens (SavesPage, ContactPage,
 * ManageTeamsScreen, etc.).  Import these instead of redefining them per-page.
 */
import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

/** Full-height scrollable page wrapper used by all route-level screens. */
export const PageContainer = styled.div`
  display: flex;
  flex-direction: column;
  min-height: ${({ theme }) => theme.sizes.page};
  padding: ${({ theme }) => theme.spacing.xxl};
  padding-bottom: calc(
    ${({ theme }) => theme.spacing.xxl} + ${({ theme }) => theme.sizes.bottomRoom}
  );
  max-width: ${({ theme }) => theme.sizes.frame};
  > h1 {
    font-family: ${({ theme }) => theme.fonts.heading};
    text-transform: uppercase;
    font-size: ${({ theme }) => theme.fontSizes.displayMd};
    color: ${({ theme }) => theme.colors.textDialog};
  }
  ${mq.mobile} {
    > h1 {
      font-size: ${({ theme }) => theme.fontSizes.h1};
    }
  }
  margin: 0 auto;
  width: 94%;
  padding-inline: max(0px, env(safe-area-inset-left) - 3vw)
    max(0px, env(safe-area-inset-right) - 3vw);

  ${mq.mobile} {
    padding-top: ${({ theme }) => theme.spacing.md};
    padding-bottom: calc(
      ${({ theme }) => theme.spacing.lg} + ${({ theme }) => theme.sizes.bottomRoom}
    );
    height: ${({ theme }) => theme.sizes.page};
    overflow-y: auto;
    scroll-padding-bottom: ${({ theme }) => theme.sizes.bottomRoom};
    -webkit-overflow-scrolling: touch;
    /* Flex children must not shrink so overflow-y: auto can scroll long pages. */
    > * {
      flex-shrink: 0;
    }
  }
`;

/** Top bar containing the back button (and optionally a title / actions). */
export const PageHeader = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  margin-bottom: ${({ theme }) => theme.spacing.md};
  ${mq.mobile} {
    margin-bottom: ${({ theme }) => theme.spacing.xs};
  }
`;

/** Consistent back-navigation button used across all route-level screens. */
export const BackBtn = styled.button`
  overflow-wrap: anywhere;
  text-align: left;
  background: transparent;
  color: ${({ theme }) => theme.colors.textLink};
  border: none;
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-family: inherit;
  cursor: pointer;
  padding: ${({ theme }) => theme.spacing.xs} 0;
  min-height: ${({ theme }) => theme.sizes.btnLg};

  &:hover {
    color: ${({ theme }) => theme.colors.textDialog};
    text-decoration: underline;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
    border-radius: ${({ theme }) => theme.radii.sm};
  }
`;
