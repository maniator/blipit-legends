import { mq } from "@shared/utils/mediaQueries";
import { Link } from "react-router";
import styled, { css } from "styled-components";

export const PageTitle = styled.h1`
  font-size: ${({ theme }) => theme.fontSizes.h1};
  color: ${({ theme }) => theme.colors.textPrimary};
  margin: 0 0 ${({ theme }) => theme.spacing.xl};
`;

/** The season's days are one long list, up to several screens above today. */
export const GoToDayLink = styled.a`
  display: inline-flex;
  align-items: center;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  margin-bottom: ${({ theme }) => theme.spacing.sm};
  color: ${({ theme }) => theme.colors.accentPrimary};
  font-size: ${({ theme }) => theme.fontSizes.body};
`;

export const ScheduleList = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.xl};
`;

export const DaySection = styled.section``;

export const DayHeader = styled.h2`
  scroll-margin-top: ${({ theme }) => theme.spacing.md};
  outline: none;
  font-size: ${({ theme }) => theme.fontSizes.subLg};
  color: ${({ theme }) => theme.colors.textHint};
  font-weight: 600;
  margin: 0 0 ${({ theme }) => theme.spacing.sm};
  text-transform: uppercase;
  letter-spacing: 0.06em;
`;

const gameRow = css`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  padding: ${({ theme }) => theme.spacing.sm} 0;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderFormAlpha30};
  font-size: ${({ theme }) => theme.fontSizes.body};
  color: ${({ theme }) => theme.colors.textBody};

  ${mq.mobile} {
    gap: ${({ theme }) => theme.spacing.s6};
  }

  &:last-child {
    border-bottom: none;
  }
`;

export const GameRow = styled.div`
  ${gameRow}
  /* On narrow phones the buttons of a game that was left go below its score. */
  flex-wrap: wrap;
`;

/** A finished game. The whole row opens its breakdown. */
export const FinishedGameRow = styled(Link)`
  ${gameRow}
  min-height: ${({ theme }) => theme.sizes.btnLg};
  text-decoration: none;

  &:hover {
    background: ${({ theme }) => theme.colors.bgSurface};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

/** Wide enough for three letters, so that the @ signs line up on a phone. */
const teamColumn = css`
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textPrimary};
  min-width: 44px;
`;

export const GameRowAway = styled.span`
  ${teamColumn}
`;

export const GameRowHome = styled.span`
  ${teamColumn}
`;

/** Shows that a finished game can be opened. */
export const GameRowArrow = styled.span`
  color: ${({ theme }) => theme.colors.textHint};
`;

export const GameRowResult = styled.span`
  white-space: nowrap;
  margin-left: auto;
  font-weight: 600;
  color: ${({ theme }) => theme.colors.accentPrimary};
  font-variant-numeric: tabular-nums;
`;

/** Wide enough for "Sunset", so that what follows lines up. */
export const GameRowTime = styled.span`
  min-width: 40px;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textHint};
`;

export const GameRowStatus = styled.span<{ $status: "scheduled" | "in_progress" | "completed" }>`
  white-space: nowrap;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme, $status }) =>
    $status === "in_progress" ? theme.colors.statusSuccess : theme.colors.textFaint};
`;

export const GameRowActions = styled.div`
  margin-left: auto;
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: ${({ theme }) => theme.spacing.xs};
`;

export const SimulateError = styled.p.attrs({ role: "alert" })`
  flex-basis: 100%;
  margin: 0;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textDanger};
`;
