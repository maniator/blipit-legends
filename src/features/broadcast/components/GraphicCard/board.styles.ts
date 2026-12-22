import styled, { css } from "styled-components";

import { cq } from "../containerQueries";

/** Three rows of this make a card no taller than the two lines of text on the others. */
const ROW = "18px";

const clipped = css`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

export const Chip = styled.span<{ $color: string; $ink: string }>`
  flex-shrink: 0;
  display: block;
  min-width: 38px;
  padding: 0 ${({ theme }) => theme.spacing.xs};
  box-sizing: border-box;
  background: ${({ $color }) => $color};
  color: ${({ $ink }) => $ink};
  font-weight: 800;
  text-align: center;
`;

export const Name = styled.strong`
  ${clipped}
`;

export const Lead = styled.span`
  flex-shrink: 0;
  color: ${({ theme }) => theme.colors.textScoreHeader};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: 700;
`;

export const Note = styled.span`
  ${clipped}
  color: ${({ theme }) => theme.colors.textBody};
  font-size: ${({ theme }) => theme.fontSizes.xs};
`;

export const TeamRows = styled.div`
  min-width: 0;
`;

export const TeamRow = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  padding-right: ${({ theme }) => theme.spacing.md};
  font-size: ${({ theme }) => theme.fontSizes.display};
  line-height: 30px;

  ${cq.phone} {
    font-size: ${({ theme }) => theme.fontSizes.md};
    line-height: 26px;
  }
`;

export const Starter = styled.span`
  ${clipped}
  flex-shrink: 2;
  margin-left: auto;
  color: ${({ theme }) => theme.colors.textBody};
  font-size: ${({ theme }) => theme.fontSizes.base};

  ${Note} {
    margin-left: ${({ theme }) => theme.spacing.s6};
  }
  ${cq.phone} {
    ${Note} {
      display: none;
    }
  }
`;

export const Innings = styled.table`
  border-collapse: collapse;
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-variant-numeric: tabular-nums;
  line-height: ${ROW};
  text-align: center;

  caption {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
  }
  th,
  td {
    min-width: clamp(14px, 2.3cqw, 20px);
    padding: 1px 0;
    font-weight: 600;
  }
  thead th {
    color: ${({ theme }) => theme.colors.textScoreHeader};
    font-size: ${({ theme }) => theme.fontSizes.xs};
  }
  th[data-long] {
    min-width: clamp(18px, 2.3cqw, 20px);
  }
  ${cq.narrow} {
    th,
    td {
      min-width: 20px;
    }
  }
`;

/** Which break this is, in the corner over the teams. */
export const When = styled.td`
  color: ${({ theme }) => theme.colors.textScoreHeader};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  white-space: nowrap;
`;

export const Total = styled.td`
  && {
    min-width: clamp(18px, 2.8cqw, 24px);
    font-weight: 800;
  }
  ${cq.narrow} {
    && {
      min-width: 24px;
    }
  }
`;

export const Players = styled.ol<{ $grid: boolean; $turns: boolean }>`
  display: grid;
  grid-auto-flow: column;
  grid-template-rows: repeat(3, ${ROW});
  ${({ $grid }) => $grid && "grid-auto-columns: minmax(0, auto);"}
  column-gap: ${({ theme }) => theme.spacing.md};
  min-width: 0;
  margin: 0;
  padding: ${({ theme }) => theme.spacing.xxs} ${({ theme }) => theme.spacing.sm};
  font-size: ${({ theme }) => theme.fontSizes.base};
  line-height: ${ROW};
  list-style: none;

  ${cq.phone} {
    column-gap: ${({ theme }) => theme.spacing.s6};
    padding: ${({ theme }) => theme.spacing.xxs} ${({ theme }) => theme.spacing.s6};
  }
  /* Whole names matter more than positions, so those show only where there is plenty of room. */
  ${({ $grid }) =>
    $grid &&
    css`
      ${Note} {
        display: none;
      }
      ${cq.roomy} {
        ${Note} {
          display: inline;
        }
      }
      ${cq.slim} {
        column-gap: ${({ theme }) => theme.spacing.xs};
        padding: ${({ theme }) => theme.spacing.xxs} ${({ theme }) => theme.spacing.xs};
        font-size: ${({ theme }) => theme.fontSizes.xs};
      }
    `}
  ${({ $turns }) =>
    $turns &&
    css`
      ${cq.narrow} {
        font-size: ${({ theme }) => theme.fontSizes.md};
        ${Note} {
          display: inline;
        }
      }
    `}
`;

/** While an order is read out, three hitters at a time: a narrow stage shows only those three. */
export const Player = styled.li<{ $read: boolean }>`
  display: flex;
  align-items: baseline;
  gap: ${({ theme }) => theme.spacing.s6};
  min-width: 0;

  ${({ $read, theme }) =>
    !$read && `${Name} { color: ${theme.colors.textBody}; font-weight: 500; }`}
  ${cq.phone} {
    gap: ${({ theme }) => theme.spacing.xs};
  }
  ${cq.narrow} {
    ${({ $read }) => !$read && "display: none;"}
  }
`;
