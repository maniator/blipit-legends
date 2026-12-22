import { mq } from "@shared/utils/mediaQueries";
import { Link } from "react-router";
import styled, { css } from "styled-components";

export const TeamHeader = styled.header`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.lg};
  margin-bottom: ${({ theme }) => theme.spacing.xl};
`;

export const PageTitle = styled.h1`
  font-size: ${({ theme }) => theme.fontSizes.h1};
  color: ${({ theme }) => theme.colors.textPrimary};
  margin: 0 0 ${({ theme }) => theme.spacing.xs};
`;

export const RecordLine = styled.p`
  font-size: ${({ theme }) => theme.fontSizes.body};
  color: ${({ theme }) => theme.colors.textHint};
  margin: 0;
`;

export const SectionHeading = styled.h2`
  font-size: ${({ theme }) => theme.fontSizes.h3};
  color: ${({ theme }) => theme.colors.textPrimary};
  margin: 0 0 ${({ theme }) => theme.spacing.sm};
`;

export const PitcherList = styled.ul`
  list-style: none;
  padding: 0;
  margin: 0 0 ${({ theme }) => theme.spacing.xl};
`;

export const PitcherRow = styled.li`
  display: flex;
  align-items: center;
  justify-content: space-between;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderFormAlpha30};
  font-size: ${({ theme }) => theme.fontSizes.body};
  color: ${({ theme }) => theme.colors.textBody};
  min-height: ${({ theme }) => theme.sizes.btnLg};

  /* A mouse doesn't need a row as tall as a thumb does. */
  ${mq.canHover} {
    min-height: ${({ theme }) => theme.sizes.inputSm};
  }

  &:last-child {
    border-bottom: none;
  }
`;

export const PitcherName = styled.span`
  flex: 1;
`;

const underlinedLink = css`
  text-decoration: underline;
  text-decoration-color: ${({ theme }) => theme.colors.textHint};
  text-underline-offset: 4px;
`;

const focusOutline = css`
  outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
  outline-offset: 2px;
  border-radius: ${({ theme }) => theme.radii.sm};
`;

/** The part of a link that is underlined: the name without the shirt number before it. */
export const LinkText = styled.span``;

/** Fills the row up to the status pill, so that a thumb can't miss the name. */
export const PlayerLink = styled(Link)`
  flex: 1;
  align-self: stretch;
  display: flex;
  align-items: center;
  min-width: 0;
  color: ${({ theme }) => theme.colors.textLink};
  text-decoration: none;

  ${LinkText} {
    ${underlinedLink}
  }

  &:hover ${LinkText} {
    text-decoration-color: currentColor;
  }

  &:focus-visible {
    ${focusOutline}
  }
`;

export const PitcherRole = styled.span`
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textHint};
  margin-right: ${({ theme }) => theme.spacing.sm};
`;

export const ResultsTable = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: ${({ theme }) => theme.fontSizes.body};
  margin-bottom: ${({ theme }) => theme.spacing.xl};
`;

/** The day and the opponent start at the left, the result ends at the right. */
const resultsColumn = css`
  &:nth-child(3) {
    text-align: center;
  }

  &:last-child {
    text-align: right;
  }
`;

export const ResultsTh = styled.th`
  text-align: left;
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.sm};
  color: ${({ theme }) => theme.colors.textHint};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: 600;
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderFormAlpha30};

  ${resultsColumn}
`;

export const ResultsTd = styled.td`
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.sm};
  color: ${({ theme }) => theme.colors.textBody};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderFormAlpha30};

  ${resultsColumn}
`;

export const ResultsTr = styled.tr<{ $opens: boolean }>`
  /* Holds the link that fills the row. Safari ignores "position: relative" on a table row, and every
     tap would open the last game. */
  transform: translate(0);
  height: ${({ theme }) => theme.sizes.btnLg};

  ${mq.canHover} {
    height: ${({ theme }) => theme.sizes.inputSm};
  }

  &:hover {
    background: ${({ $opens, theme }) => ($opens ? theme.colors.bgSurface : "none")};
  }

  &:last-child td {
    border-bottom: none;
  }
`;

/** The opponent's name. The whole row opens the game's box score. */
export const GameLink = styled(Link)`
  color: ${({ theme }) => theme.colors.textLink};
  ${underlinedLink}

  &::after {
    content: "";
    position: absolute;
    inset: 0;
  }

  &:hover {
    text-decoration-color: currentColor;
  }

  &:focus-visible {
    outline: none;
  }

  &:focus-visible::after {
    ${focusOutline}
  }
`;

export const ResultChip = styled.span<{ $result: "W" | "L" | "T" }>`
  display: inline-block;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: 700;
  padding: 2px 8px;
  border-radius: ${({ theme }) => theme.radii.pill};
  background: ${({ $result, theme }) =>
    $result === "W"
      ? theme.colors.chipSuccessBg
      : $result === "L"
        ? theme.colors.chipDangerBg
        : theme.colors.chipNeutralBg};
  border: 1px solid
    ${({ $result, theme }) =>
      $result === "W"
        ? theme.colors.chipSuccessBorder
        : $result === "L"
          ? theme.colors.chipDangerBorder
          : theme.colors.chipNeutralBorder};
  color: ${({ $result, theme }) =>
    $result === "W"
      ? theme.colors.statusSuccess
      : $result === "L"
        ? theme.colors.textDanger
        : theme.colors.textHint};
`;
