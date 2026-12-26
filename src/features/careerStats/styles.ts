/**
 * Shared styled-components for career stats tables.
 * Used by CareerStatsPage and PlayerCareerPage.
 */
import styled from "styled-components";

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
export const TableWrapper = styled.div`
  overflow-x: auto;
  -webkit-overflow-scrolling: touch;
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
    `cursor: pointer; user-select: none; &:hover { color: ${theme.colors.textLight}; }`}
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

/** Highlighted totals row (used by the league box score). */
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
  padding: ${({ theme }) => theme.spacing.s6} 0;
  text-align: left;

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

/** Shows the rest of a list, or hides it again. */
export const MoreButton = styled.button`
  display: block;
  width: 100%;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  margin-top: ${({ theme }) => theme.spacing.sm};
  background: transparent;
  color: ${({ theme }) => theme.colors.textLink};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.md};
  font: inherit;
  font-size: ${({ theme }) => theme.fontSizes.base};
  cursor: pointer;

  &:hover {
    background: ${({ theme }) => theme.colors.bgSurface};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

/** Says in words which games the numbers are of. */
export const GamesStatus = styled.p`
  margin: 0 0 ${({ theme }) => theme.spacing.md};
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.base};
`;
