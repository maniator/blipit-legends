import { mq } from "@shared/utils/mediaQueries";
import { Link } from "react-router";
import styled, { css } from "styled-components";

export const Card = styled.section`
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderAccent};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing.lg};
  margin-bottom: ${({ theme }) => theme.spacing.xl};
`;

export const CardHeader = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.md};
`;

export const Opponents = styled.span`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  color: ${({ theme }) => theme.colors.textHint};
`;

export const CardTitle = styled.h2`
  font-size: ${({ theme }) => theme.fontSizes.h2};
  color: ${({ theme }) => theme.colors.textPrimary};
  margin: 0 0 ${({ theme }) => theme.spacing.xs};

  /* Focused by the page, not by the player. */
  &:focus {
    outline: none;
  }
`;

export const Standing = styled.p`
  font-size: ${({ theme }) => theme.fontSizes.body};
  color: ${({ theme }) => theme.colors.textBody};
  margin: 0 0 ${({ theme }) => theme.spacing.md};
`;

export const Games = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
`;

export const Game = styled.li`
  border-top: 1px solid ${({ theme }) => theme.colors.borderFormAlpha30};
  color: ${({ theme }) => theme.colors.textBody};
  font-size: ${({ theme }) => theme.fontSizes.body};
`;

const row = css`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  min-height: ${({ theme }) => theme.sizes.btnLg};
`;

export const GameLine = styled.div`
  ${row}
`;

export const GameResultLink = styled(Link)`
  ${row}
  color: ${({ theme }) => theme.colors.textPrimary};
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

export const GameName = styled.span`
  color: ${({ theme }) => theme.colors.textHint};
  min-width: 4.5em;
`;

export const Arrow = styled.span`
  margin-left: auto;
  color: ${({ theme }) => theme.colors.textHint};
`;

export const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.md};
  padding-bottom: ${({ theme }) => theme.spacing.md};
`;

export const LeftGame = styled.p`
  color: ${({ theme }) => theme.colors.textHint};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  margin: 0 0 ${({ theme }) => theme.spacing.sm};
`;

export const ActionButton = styled.button<{ $primary: boolean }>`
  ${({ $primary }) => $primary && "--icon-accent: currentColor;"}
  min-height: 44px;
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.lg};
  border-radius: ${({ theme }) => theme.radii.pill};
  border: 1px solid
    ${({ theme, $primary }) => ($primary ? theme.colors.accentPrimary : theme.colors.borderForm)};
  background: ${({ theme, $primary }) => ($primary ? theme.colors.accentPrimary : "transparent")};
  color: ${({ theme, $primary }) =>
    $primary ? theme.colors.btnPrimaryText : theme.colors.textSecondaryLink};
  font-family: inherit;
  font-size: ${({ theme }) => theme.fontSizes.body};
  font-weight: 600;
  cursor: pointer;

  &:hover:not(:disabled) {
    opacity: 0.85;
  }

  &:disabled,
  &[aria-disabled="true"] {
    opacity: 0.5;
    cursor: not-allowed;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

/** Between two cards. */
export const Rest = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.md};
  margin-bottom: ${({ theme }) => theme.spacing.xl};
`;

export const Waiting = styled.p`
  color: ${({ theme }) => theme.colors.textHint};
  font-size: ${({ theme }) => theme.fontSizes.body};
  margin: 0;
  padding-bottom: ${({ theme }) => theme.spacing.md};
`;

export const Problem = styled.p`
  color: ${({ theme }) => theme.colors.textDanger};
  font-size: ${({ theme }) => theme.fontSizes.body};
  margin: 0 0 ${({ theme }) => theme.spacing.md};
`;

export const MvpLine = styled.p`
  border-top: 1px solid ${({ theme }) => theme.colors.borderFormAlpha30};
  color: ${({ theme }) => theme.colors.textBody};
  font-size: ${({ theme }) => theme.fontSizes.body};
  margin: 0;
  padding-top: ${({ theme }) => theme.spacing.md};
`;

export const MvpLink = styled(Link)`
  color: ${({ theme }) => theme.colors.accentPrimary};
  font-weight: 600;
`;

/** The name of a league above its half of the bracket. */
export const BracketLeague = styled.h3`
  color: ${({ theme }) => theme.colors.textBody};
  font-size: ${({ theme }) => theme.fontSizes.body};
  margin: ${({ theme }) => theme.spacing.lg} 0 ${({ theme }) => theme.spacing.sm};
`;

/** The series of the rounds before this one. */
export const EarlierRounds = styled.details`
  margin-bottom: ${({ theme }) => theme.spacing.xl};

  & > summary {
    color: ${({ theme }) => theme.colors.textSecondaryLink};
    cursor: pointer;
    font-size: ${({ theme }) => theme.fontSizes.body};
    line-height: 44px;
  }
`;

/** The semifinals above each other on the left, and the final between them on the right. */
export const BracketGrid = styled.div`
  --bracket-gap: ${({ theme }) => theme.spacing.xl};
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: ${({ theme }) => theme.spacing.lg} var(--bracket-gap);
  max-width: 640px;
  margin-top: ${({ theme }) => theme.spacing.md};

  ${mq.mobile} {
    --bracket-gap: ${({ theme }) => theme.spacing.lg};
  }
`;

export const BracketBox = styled.div<{ $column: 1 | 2 }>`
  position: relative;
  grid-column: ${({ $column }) => $column};
  ${({ $column }) => $column === 2 && "grid-row: 1 / 3;"}
  align-self: center;
  background: ${({ theme }) => theme.colors.bgInput};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.md};
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.md};
`;

export const BracketTitle = styled.h4`
  color: ${({ theme }) => theme.colors.textHint};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: 400;
  margin: 0 0 ${({ theme }) => theme.spacing.xs};
`;

export const BracketTeams = styled.ul`
  list-style: none;
  margin: 0;
  padding: 0;
`;

export const BracketTeam = styled.li<{ $isWinner: boolean; $isOut: boolean }>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  color: ${({ theme, $isOut }) => ($isOut ? theme.colors.textHint : theme.colors.textBody)};
  font-size: ${({ theme }) => theme.fontSizes.body};
  font-weight: ${({ $isWinner }) => ($isWinner ? 700 : 400)};
  line-height: 1.7;
`;

export const Seed = styled.span`
  color: ${({ theme }) => theme.colors.textHint};
  font-weight: 400;
  min-width: 1em;
`;

export const Wins = styled.span`
  margin-left: auto;
  font-variant-numeric: tabular-nums;
`;

export const ScreenReaderOnly = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`;
