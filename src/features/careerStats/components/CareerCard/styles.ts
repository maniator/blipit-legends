import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

/** Cream card stock with dark ink, whatever is around it. */
export const Card = styled.article<{ $color: string }>`
  background: ${({ theme }) => theme.colors.cardStock};
  color: ${({ theme }) => theme.colors.cardInk};
  border: 1px solid ${({ theme }) => theme.colors.cardRule};
  border-top: 8px solid ${({ $color }) => $color};
  border-radius: ${({ theme }) => theme.radii.card};
  padding: ${({ theme }) => theme.spacing.lg};
  margin-bottom: ${({ theme }) => theme.spacing.xl};

  ${mq.mobile} {
    padding: ${({ theme }) => theme.spacing.md};
  }

  /* The app paints every element white by itself. */
  * {
    color: inherit;
  }

  button:focus-visible,
  [tabindex]:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.cardInk};
    outline-offset: 1px;
  }
`;

export const CardHead = styled.header`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  padding-bottom: ${({ theme }) => theme.spacing.md};
  border-bottom: 2px solid ${({ theme }) => theme.colors.cardInk};
`;

export const Number = styled.span`
  min-width: 2ch;
  color: ${({ theme }) => theme.colors.cardAccent};
  font-size: ${({ theme }) => theme.fontSizes.displayMd};
  font-weight: 800;
  line-height: 1;
  text-align: center;
`;

export const Who = styled.div`
  flex: 1;
  min-width: 0;
`;

export const Name = styled.h1`
  margin: 0;
  font-size: ${({ theme }) => theme.fontSizes.h2};
  line-height: 1.15;
  overflow-wrap: anywhere;
`;

export const Basics = styled.p`
  margin: ${({ theme }) => theme.spacing.xxs} 0 0;
  color: ${({ theme }) => theme.colors.cardLabel};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 600;
`;

/** Scrolls by itself when large text makes the table wider than the card. */
export const TableScroll = styled.div`
  overflow-x: auto;
`;

export const CardTable = styled.table`
  width: 100%;
  border-collapse: collapse;
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-variant-numeric: tabular-nums;

  th,
  td {
    padding: ${({ theme }) => theme.spacing.xs} min(${({ theme }) => theme.spacing.s5}, 1vw);
    text-align: right;
    white-space: nowrap;
  }

  th:first-child {
    padding-left: ${({ theme }) => theme.spacing.xs};
    text-align: left;
  }

  thead th {
    color: ${({ theme }) => theme.colors.cardLabel};
    font-size: ${({ theme }) => theme.fontSizes.label};
  }
`;

/** Left out on phones, where the card lists it below the table. */
export const ExtraTh = styled.th`
  ${mq.mobile} {
    display: none;
  }
`;
export const ExtraTd = styled.td`
  ${mq.mobile} {
    display: none;
  }
`;

export const LeagueBand = styled.tr`
  && th {
    background: ${({ theme }) => theme.colors.cardLabel};
    color: ${({ theme }) => theme.colors.cardStock};
    font-size: ${({ theme }) => theme.fontSizes.label};
    letter-spacing: ${({ theme }) => theme.letterSpacing.wide};
    white-space: normal;
  }
`;

export const StatRow = styled.tr<{ $chosen: boolean }>`
  border-bottom: 1px solid ${({ theme }) => theme.colors.cardRule};
  box-shadow: ${({ $chosen, theme }) =>
    $chosen ? `inset 4px 0 0 ${theme.colors.cardAccent}` : "none"};

  &:nth-child(odd) {
    background: ${({ theme }) => theme.colors.cardStockAlt};
  }
`;

export const CareerRow = styled(StatRow)`
  && {
    background: none;
    color: ${({ theme }) => theme.colors.cardAccent};
    border-top: 2px solid ${({ theme }) => theme.colors.cardInk};
    font-weight: 800;
  }
`;

export const RowButton = styled.button`
  display: flex;
  flex-direction: column;
  justify-content: center;
  width: 100%;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: 0 0 0 ${({ theme }) => theme.spacing.xs};
  background: none;
  border: none;
  color: inherit;
  font: inherit;
  font-weight: 700;
  text-align: left;
  white-space: normal;
  text-decoration: underline;
  text-decoration-color: ${({ theme }) => theme.colors.cardRule};
  text-underline-offset: 3px;
  cursor: pointer;

  &:hover {
    text-decoration-color: currentColor;
  }
`;

export const RowNote = styled.span`
  color: ${({ theme }) => theme.colors.cardLabel};
  font-size: ${({ theme }) => theme.fontSizes.label};
  font-weight: 600;
`;

/** Says which line of the table the numbers below it go with. */
export const ExtrasTitle = styled.p`
  display: none;

  ${mq.mobile} {
    display: block;
    margin: ${({ theme }) => theme.spacing.md} 0 0;
    font-size: ${({ theme }) => theme.fontSizes.md};
    font-weight: 700;
  }
`;

/** The columns that don't fit beside the others on a phone. */
export const Extras = styled.dl`
  display: none;

  ${mq.mobile} {
    display: flex;
    flex-wrap: wrap;
    gap: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.md};
    margin: ${({ theme }) => theme.spacing.xs} 0 0;
    font-size: ${({ theme }) => theme.fontSizes.md};
    font-variant-numeric: tabular-nums;
  }

  div {
    display: flex;
    gap: ${({ theme }) => theme.spacing.xs};
  }

  dt {
    color: ${({ theme }) => theme.colors.cardLabel};
    font-weight: 600;
  }

  dd {
    margin: 0;
    font-weight: 700;
  }
`;

export const Fact = styled.p`
  margin: ${({ theme }) => theme.spacing.md} 0 0;
  padding: ${({ theme }) => theme.spacing.s10} ${({ theme }) => theme.spacing.md};
  border: 1px solid ${({ theme }) => theme.colors.cardRule};
  border-radius: ${({ theme }) => theme.radii.md};
  background: ${({ theme }) => theme.colors.cardStockAlt};
  font-size: ${({ theme }) => theme.fontSizes.body};

  strong {
    color: ${({ theme }) => theme.colors.cardAccent};
  }
`;

export const CardMessage = styled.p`
  margin: ${({ theme }) => theme.spacing.lg} 0 ${({ theme }) => theme.spacing.xs};
  font-size: ${({ theme }) => theme.fontSizes.body};
`;

export const AllSeasonsButton = styled(RowButton)`
  text-align: center;
  color: ${({ theme }) => theme.colors.cardLabel};
  font-size: ${({ theme }) => theme.fontSizes.md};
`;
