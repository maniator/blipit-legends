import styled from "styled-components";

export const Figure = styled.figure`
  margin: 0 0 ${({ theme }) => theme.spacing.lg};
  padding: ${({ theme }) => theme.spacing.md};
  border: 1px solid ${({ theme }) => theme.colors.borderCard};
  border-radius: ${({ theme }) => theme.radii.card};
  background: ${({ theme }) => theme.colors.bgGame};
`;

export const Caption = styled.figcaption`
  margin-top: ${({ theme }) => theme.spacing.sm};
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.sub};
  text-align: center;
`;

export const Drawing = styled.svg`
  display: block;
  width: 100%;
  max-width: 340px;
  margin: 0 auto;
  font-family: inherit;

  .grass {
    fill: ${({ theme }) => theme.colors.fieldGrass};
  }

  .dirt {
    fill: ${({ theme }) => theme.colors.fieldDirt};
  }

  .base {
    fill: ${({ theme }) => theme.colors.textPrimary};
  }

  .path {
    fill: none;
    stroke: ${({ theme }) => theme.colors.accentBright};
    stroke-width: 2.5;
    stroke-dasharray: 6 5;
  }

  .arrow {
    fill: ${({ theme }) => theme.colors.accentBright};
  }

  text {
    fill: ${({ theme }) => theme.colors.textPrimary};
    font-size: 13px;
    font-weight: 600;
  }
`;

export const MiniScore = styled.table`
  margin: 0 auto;
  border-collapse: collapse;
  color: ${({ theme }) => theme.colors.textScore};
  font-size: ${({ theme }) => theme.fontSizes.sub};
  font-variant-numeric: tabular-nums;

  th,
  td {
    padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.s6};
    text-align: center;
  }

  thead th {
    color: ${({ theme }) => theme.colors.textScoreHeader};
    font-weight: 400;
  }

  .total {
    color: ${({ theme }) => theme.colors.accentPrimary};
    font-weight: 700;
  }
`;

export const DotRow = styled.div`
  display: flex;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.lg};
  margin-top: ${({ theme }) => theme.spacing.sm};
  color: ${({ theme }) => theme.colors.textScoreHeader};
  font-size: ${({ theme }) => theme.fontSizes.sub};

  > span {
    display: inline-flex;
    align-items: center;
    gap: ${({ theme }) => theme.spacing.xs};
  }
`;

type DotColor = "bsoBall" | "bsoStrike" | "bsoOut";

export const Dot = styled.i<{ $lit: boolean; $color: DotColor }>`
  width: 10px;
  height: 10px;
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.full};
  background: ${({ $lit, $color, theme }) => ($lit ? theme.colors[$color] : "transparent")};
`;
