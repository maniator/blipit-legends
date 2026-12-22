import styled from "styled-components";

export const LeagueTitle = styled.h2`
  overflow-wrap: anywhere;
  font-size: ${({ theme }) => theme.fontSizes.h2};
  color: ${({ theme }) => theme.colors.textPrimary};
  margin: 0 0 ${({ theme }) => theme.spacing.sm};
`;

export const DivisionTitle = styled.h3`
  overflow-wrap: anywhere;
  font-size: ${({ theme }) => theme.fontSizes.body};
  color: ${({ theme }) => theme.colors.textBody};
  margin: 0;
`;

export const StandingsTable = styled.table`
  width: 100%;
  /* Keeps the columns of several tables in line. */
  table-layout: fixed;
  border-collapse: collapse;
  margin-bottom: ${({ theme }) => theme.spacing.xl};
  font-size: ${({ theme }) => theme.fontSizes.body};
`;

export const StandingsTh = styled.th`
  text-align: left;
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.sm};
  color: ${({ theme }) => theme.colors.textHint};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: 600;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderFormAlpha30};

  &:not(:first-child) {
    text-align: center;
    padding-inline: 2px;
    width: 48px;
  }

  &:nth-child(2),
  &:nth-child(3) {
    width: 32px;
  }
`;

export const StandingsTd = styled.td`
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.sm};
  color: ${({ theme }) => theme.colors.textBody};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderFormAlpha30};
  /* A long word in a team name would run over the numbers. */
  overflow-wrap: anywhere;

  &:not(:first-child) {
    text-align: center;
    padding-inline: 2px;
  }
`;

export const StandingsRow = styled.tr<{ $rank: number; $isLastIn: boolean; $isIn: boolean }>`
  cursor: pointer;
  background: ${({ $rank, theme }) => ($rank === 0 ? theme.colors.bgFormAlpha15 : "transparent")};
  transition: background 0.1s ease;

  &:hover {
    background: ${({ theme }) => theme.colors.bgFormAlpha15};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: -2px;
  }

  ${({ $isLastIn, theme }) =>
    $isLastIn && `td { border-bottom: 2px dashed ${theme.colors.accentPrimary}; }`}

  ${({ $isIn, theme }) =>
    $isIn && `td:first-child { box-shadow: inset 3px 0 ${theme.colors.accentPrimary}; }`}

  &:last-child td {
    border-bottom: none;
  }
`;

export const StandingsTeam = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.s6};
`;

export const StandingsTeamName = styled.span`
  font-weight: 500;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

export const YourTeam = styled.span`
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.accentPrimary};
`;

export const PlayoffSeed = styled.span`
  display: inline-block;
  min-width: 1.5em;
  margin-left: ${({ theme }) => theme.spacing.sm};
  padding: 0 ${({ theme }) => theme.spacing.xs};
  border: 1px solid ${({ theme }) => theme.colors.accentPrimary};
  border-radius: ${({ theme }) => theme.radii.sm};
  color: ${({ theme }) => theme.colors.accentPrimary};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  line-height: 1.3;
  text-align: center;
`;

/** Read out, because the mark in front of the row is only seen. */
export const InPlayoffs = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`;

/** Close under its table. */
export const PlayoffNote = styled.p`
  font-size: ${({ theme }) => theme.fontSizes.body};
  color: ${({ theme }) => theme.colors.textBody};
  margin: calc(-1 * ${({ theme }) => theme.spacing.md}) 0 ${({ theme }) => theme.spacing.md};
`;

export const TieNote = styled.p`
  font-size: ${({ theme }) => theme.fontSizes.body};
  color: ${({ theme }) => theme.colors.textHint};
  margin: 0 0 ${({ theme }) => theme.spacing.xl};
`;
