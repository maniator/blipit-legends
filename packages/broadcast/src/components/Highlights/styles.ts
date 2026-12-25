import styled from "styled-components";

import { cq } from "../containerQueries";
import { panelSurface } from "../shared.styles";

export const Bar = styled.div`
  ${panelSurface}
  pointer-events: auto;
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.xs};
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.sm};
  border-radius: ${({ theme }) => theme.radii.lg};
`;

export const Count = styled.span`
  min-width: 7.5em;
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 700;
  text-align: center;
  font-variant-numeric: tabular-nums;
`;

/** One slim strip: the play is the thing to look at. */
export const Strip = styled.div`
  ${panelSurface}
  display: flex;
  width: fit-content;
  /* The same limits as every other card, so the players stay in view. */
  max-width: min(36cqw, 520px);
  overflow: hidden;
  border-radius: ${({ theme }) => theme.radii.lg};

  ${cq.narrow} {
    max-width: 100%;
  }
`;

export const Words = styled.div`
  min-width: 0;
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.md};
  font-size: ${({ theme }) => theme.fontSizes.md};
  line-height: 1.35;
  overflow-wrap: anywhere;

  strong {
    margin-right: ${({ theme }) => theme.spacing.sm};
    font-size: ${({ theme }) => theme.fontSizes.lg};
  }
  ${cq.squat} {
    padding: ${({ theme }) => theme.spacing.xxs} ${({ theme }) => theme.spacing.sm};
  }
`;

export const Situation = styled.div`
  color: ${({ theme }) => theme.colors.textScoreHeader};
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-weight: 700;
`;
