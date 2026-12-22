import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export const SeasonTitle = styled.h1`
  overflow-wrap: anywhere;
  font-size: ${({ theme }) => theme.fontSizes.h1};
  color: ${({ theme }) => theme.colors.textPrimary};
  margin: 0 0 ${({ theme }) => theme.spacing.md};
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  flex-wrap: wrap;
`;

export const StatusChip = styled.span<{ $status: "active" | "complete" | "abandoned" }>`
  display: inline-block;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: 600;
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.radii.pill};
  background: ${({ $status, theme }) =>
    $status === "active"
      ? theme.colors.chipSuccessBg
      : $status === "complete"
        ? theme.colors.chipAccentBg
        : theme.colors.chipNeutralBg};
  border: 1px solid
    ${({ $status, theme }) =>
      $status === "active"
        ? theme.colors.chipSuccessBorder
        : $status === "complete"
          ? theme.colors.chipAccentBorder
          : theme.colors.chipNeutralBorder};
  color: ${({ theme, $status }) =>
    $status === "active"
      ? theme.colors.statusSuccess
      : $status === "complete"
        ? theme.colors.accentPrimary
        : theme.colors.textHint};
`;

export const ManagedTeamLine = styled.p`
  font-size: ${({ theme }) => theme.fontSizes.body};
  color: ${({ theme }) => theme.colors.textBody};
  margin: 0 0 ${({ theme }) => theme.spacing.md};
  overflow-wrap: anywhere;

  &:focus {
    outline: none;
  }
`;

export const ManagedTeamForm = styled.form`
  display: flex;
  flex-wrap: wrap;
  align-items: stretch;
  gap: ${({ theme }) => theme.spacing.sm};
  margin-bottom: ${({ theme }) => theme.spacing.xl};

  & select {
    flex: 1;
    min-width: 160px;
    max-width: 320px;
    min-height: 44px;
  }

  & button {
    min-height: 44px;
  }
`;

export const ManagedTeamHint = styled.p`
  flex-basis: 100%;
  font-size: ${({ theme }) => theme.fontSizes.body};
  color: ${({ theme }) => theme.colors.textHint};
  margin: 0;
`;

export const SeasonMeta = styled.div`
  margin-bottom: ${({ theme }) => theme.spacing.xl};
`;

export const TieNote = styled.p`
  font-size: ${({ theme }) => theme.fontSizes.body};
  color: ${({ theme }) => theme.colors.textHint};
  margin: 0 0 ${({ theme }) => theme.spacing.xl};
`;

export const GameDayRow = styled.p`
  font-size: ${({ theme }) => theme.fontSizes.body};
  color: ${({ theme }) => theme.colors.textHint};
  margin: 0 0 ${({ theme }) => theme.spacing.xs};
`;

export const SeasonProgress = styled.progress`
  width: 100%;
  max-width: 320px;
  height: 6px;
  appearance: none;
  border: none;
  border-radius: ${({ theme }) => theme.radii.sm};
  background: ${({ theme }) => theme.colors.bgFormAlpha15};
  display: block;

  &::-webkit-progress-bar {
    background: ${({ theme }) => theme.colors.bgFormAlpha15};
    border-radius: ${({ theme }) => theme.radii.sm};
  }

  &::-webkit-progress-value {
    background: ${({ theme }) => theme.colors.accentPrimary};
    border-radius: ${({ theme }) => theme.radii.sm};
  }

  &::-moz-progress-bar {
    background: ${({ theme }) => theme.colors.accentPrimary};
    border-radius: ${({ theme }) => theme.radii.sm};
  }
`;

export const LeagueTitle = styled.h2`
  font-size: ${({ theme }) => theme.fontSizes.h2};
  color: ${({ theme }) => theme.colors.textPrimary};
  margin: 0 0 ${({ theme }) => theme.spacing.sm};
`;

export const DivisionTitle = styled.h3`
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

export const StandingsRow = styled.tr<{ $rank: number }>`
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

  &:last-child td {
    border-bottom: none;
  }
`;

export const StandingsTeamName = styled.span`
  font-weight: 500;
  color: ${({ theme }) => theme.colors.textPrimary};
`;

export const YourTeam = styled.span`
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.accentPrimary};
`;

export const StandingsHeading = styled.h2`
  font-size: ${({ theme }) => theme.fontSizes.h3};
  color: ${({ theme }) => theme.colors.textPrimary};
  margin: 0 0 ${({ theme }) => theme.spacing.sm};
`;

export const SimulateSection = styled.div`
  margin-bottom: ${({ theme }) => theme.spacing.xl};
`;

export const SimulateButton = styled.button`
  background: ${({ theme }) => theme.colors.accentPrimary};
  color: ${({ theme }) => theme.colors.btnPrimaryText};
  border: none;
  border-radius: ${({ theme }) => theme.radii.pill};
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.xl};
  font-size: ${({ theme }) => theme.fontSizes.body};
  font-weight: 600;
  cursor: pointer;
  transition: opacity 0.15s ease;

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }

  &:not(:disabled):hover {
    opacity: 0.85;
  }

  &:not(:disabled):active {
    opacity: 0.7;
  }
`;

export const SimulateError = styled.p.attrs({ role: "alert" })`
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDanger};
  margin: ${({ theme }) => theme.spacing.xs} 0 0;
`;

export const NavCardGrid = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};

  ${mq.notMobile} {
    flex-direction: row;
    flex-wrap: wrap;
  }
`;

export const NavCard = styled.div`
  flex: 1;
  min-width: 160px;
  background: ${({ theme }) => theme.colors.bgFormAlpha15};
  border: 1px solid ${({ theme }) => theme.colors.borderFormAlpha30};
  border-radius: ${({ theme }) => theme.radii.card};
`;

export const NavCardLink = styled.a`
  display: block;
  padding: ${({ theme }) => theme.spacing.lg};
  text-decoration: none;
  cursor: pointer;

  &:hover {
    text-decoration: none;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
    border-radius: ${({ theme }) => theme.radii.card};
  }
`;

export const NavCardTitle = styled.p`
  font-size: ${({ theme }) => theme.fontSizes.body};
  color: ${({ theme }) => theme.colors.accentPrimary};
  font-weight: 600;
  margin: 0 0 ${({ theme }) => theme.spacing.xs};
`;

export const NavCardSub = styled.p`
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textHint};
  margin: 0;
`;

export const ChampionBanner = styled.div`
  background: ${({ theme }) => theme.colors.chipWarnBg};
  border: 1px solid ${({ theme }) => theme.colors.chipWarnBorder};
  border-radius: ${({ theme }) => theme.radii.card};
  padding: ${({ theme }) => theme.spacing.md} ${({ theme }) => theme.spacing.lg};
  margin-bottom: ${({ theme }) => theme.spacing.xl};
  font-size: ${({ theme }) => theme.fontSizes.h3};
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textWarnBold};
  /* Clear of the fixed bar when it is scrolled into view. */
  scroll-margin: ${({ theme }) => theme.spacing.xl};

  &:focus {
    outline: none;
  }
`;

export const AdvanceReadyMsg = styled.p`
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBody};
  margin: ${({ theme }) => theme.spacing.xs} 0 0;
`;

export const GameActionRow = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing.sm};
  flex-wrap: wrap;
  margin-top: ${({ theme }) => theme.spacing.xs};
`;

export const SkipAheadSection = styled.div`
  margin-top: ${({ theme }) => theme.spacing.md};
`;

export const SkipAheadMsg = styled.p`
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textBody};
  margin: ${({ theme }) => theme.spacing.xs} 0;

  &:focus {
    outline: none;
  }

  &:empty {
    margin: 0;
  }
`;

export const RenameForm = styled.form`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.xs};
  margin-bottom: ${({ theme }) => theme.spacing.md};
`;

export const RenameInput = styled.input`
  flex: 1;
  min-width: 0;
  min-height: 44px;
  background: ${({ theme }) => theme.colors.bgInput};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  color: ${({ theme }) => theme.colors.textPrimary};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: 0 ${({ theme }) => theme.spacing.s10};
  font-family: inherit;
  font-size: ${({ theme }) => theme.fontSizes.h2};

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 1px;
  }
`;

export const RenameIconButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 44px;
  min-height: 44px;
  background: none;
  border: none;
  border-radius: ${({ theme }) => theme.radii.lg};
  color: ${({ theme }) => theme.colors.textHint};
  font-size: ${({ theme }) => theme.fontSizes.body};
  cursor: pointer;

  &:hover:not(:disabled) {
    color: ${({ theme }) => theme.colors.textPrimary};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }

  &:disabled {
    opacity: 0.5;
    cursor: not-allowed;
  }
`;

export const RenameError = styled.p.attrs({ role: "alert" })`
  flex-basis: 100%;
  margin: 0;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDanger};
`;
