/**
 * Shared styled-components for career stats tables.
 * Used by CareerStatsPage and PlayerCareerPage.
 */
import { PageContainer } from "@shared/components/PageLayout/styles";
import { mq } from "@shared/utils/mediaQueries";
import styled, { css } from "styled-components";

export const CareerContainer = styled(PageContainer)`
  max-width: 900px;
`;

/** Row of tab buttons. */
export const TabBar = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing.sm};
  margin-bottom: ${({ theme }) => theme.spacing.lg};
`;

/** Individual tab button — active state controlled via $active transient prop. */
export const TabBtn = styled.button<{ $active: boolean }>`
  background: ${({ $active, theme }) => ($active ? theme.colors.btnPrimaryBg : "transparent")};
  color: ${({ $active, theme }) =>
    $active ? theme.colors.accentPrimary : theme.colors.textSubdued};
  border: 1px solid
    ${({ $active, theme }) => ($active ? theme.colors.borderAccent : theme.colors.borderSubtle)};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.xl};
  font-size: ${({ theme }) => theme.fontSizes.subLg};
  font-family: inherit;
  font-weight: ${({ $active }) => ($active ? "600" : "400")};
  cursor: pointer;
  min-height: ${({ theme }) => theme.sizes.btnMd};
  ${mq.noHover} {
    min-height: ${({ theme }) => theme.sizes.btnLg};
  }

  &:hover {
    background: ${({ $active, theme }) =>
      $active ? theme.colors.btnPrimaryBgHover : theme.colors.bgSurface};
    color: ${({ $active, theme }) =>
      $active ? theme.colors.accentPrimary : theme.colors.textLink};
    border-color: ${({ $active, theme }) =>
      $active ? theme.colors.borderAccent : theme.colors.borderForm};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

/** Scrollable wrapper for the stats table on mobile. */
export const TableWrapper = styled.div.attrs({ role: "region", tabIndex: 0 })<{
  $playerNames?: boolean;
}>`
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
  &:focus-visible,
  th:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: -2px;
  }

  /* Keep the player in view as the rest of their stats scroll horizontally. */
  ${({ $playerNames }) =>
    $playerNames &&
    css`
      ${mq.mobile} {
        --name-width: min(35vw, 9rem);
        scroll-padding-inline-start: var(--name-width);
        th:first-child,
        td:first-child {
          position: sticky;
          left: 0;
          width: var(--name-width);
          min-width: var(--name-width);
          max-width: var(--name-width);
          background: ${({ theme }) => theme.colors.bgGame};
        }
      }
    `}
`;

/** Full-width stats table. */
export const StatsTable = styled.table`
  width: 100%;
  border-collapse: collapse;
  min-width: 600px;
`;

/** Table header cell. */
export const Th = styled.th<{ $sortable?: boolean }>`
  text-align: left;
  padding: ${({ theme }) => theme.spacing.sm};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderSubtle};
  font-size: ${({ theme }) => theme.fontSizes.label};
  color: ${({ theme }) => theme.colors.textSubdued};
  font-weight: 600;
  white-space: nowrap;
  ${({ $sortable, theme }) =>
    $sortable &&
    css`
      cursor: pointer;
      user-select: none;
      &:hover {
        color: ${theme.colors.textLight};
      }
      ${mq.noHover} {
        height: ${theme.sizes.btnLg};
        min-width: ${theme.sizes.btnLg};
      }
    `}
`;

/** Table data cell. */
export const Td = styled.td`
  padding: ${({ theme }) => theme.spacing.sm};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderTableRow};
  font-size: ${({ theme }) => theme.fontSizes.base};
  color: ${({ theme }) => theme.colors.textLight};
  white-space: nowrap;
`;

/** Shown when a page has no data to display. */
export const EmptyState = styled.p`
  text-align: center;
  padding: ${({ theme }) => theme.spacing.s40};
  color: ${({ theme }) => theme.colors.textDimmer};
  font-size: ${({ theme }) => theme.fontSizes.md};
`;

/** Highlighted totals row (used by PlayerCareerPage). */
export const TotalsRow = styled.tr`
  background: ${({ theme }) => theme.colors.bgSurface};

  td {
    color: ${({ theme }) => theme.colors.textLink};
    font-weight: 600;
    border-bottom: 2px solid ${({ theme }) => theme.colors.borderPanel};
  }
`;

/** Section label above a table (used by PlayerCareerPage). */
export const SectionLabel = styled.h2`
  color: ${({ theme }) => theme.colors.textSubdued};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.letterSpacing.widest};
  margin: 0 0 ${({ theme }) => theme.spacing.sm};
  font-weight: 600;
`;

/** Clickable player name in a table row — navigates to player career page (used by CareerStatsPage). */
export const PlayerLink = styled.button`
  background: transparent;
  border: none;
  color: ${({ theme }) => theme.colors.textLink};
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-family: inherit;
  cursor: pointer;
  padding: 0;
  text-align: left;
  ${mq.noHover} {
    min-width: ${({ theme }) => theme.sizes.btnLg};
    min-height: ${({ theme }) => theme.sizes.btnLg};
  }
  ${mq.mobile} {
    width: 100%;
    white-space: normal;
    overflow-wrap: anywhere;
  }

  &:hover {
    color: ${({ theme }) => theme.colors.textBody};
    text-decoration: underline;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
    border-radius: ${({ theme }) => theme.radii.xxs};
  }
`;
