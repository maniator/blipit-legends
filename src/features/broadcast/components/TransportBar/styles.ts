import styled from "styled-components";

import { cq } from "../containerQueries";
import { panelSurface } from "../shared.styles";

export const Bar = styled.div`
  ${panelSurface}
  pointer-events: auto;
  display: flex;
  align-items: center;
  max-width: 100%;
  padding: 0 ${({ theme }) => theme.spacing.xs};
  border-radius: ${({ theme }) => theme.radii.lg};

  ${cq.narrow} {
    width: 100%;
    justify-content: space-between;
  }
`;

/** Pace and camera also live in settings, where narrow stages reach them. */
export const QuickSelects = styled.div`
  display: none;
  gap: ${({ theme }) => theme.spacing.sm};
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.sm};

  ${cq.roomy} {
    display: flex;
  }
`;

export const ManagerLabel = styled.span`
  padding: 0 ${({ theme }) => theme.spacing.xs};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 700;

  ${cq.narrow} {
    display: none;
  }
`;

export const SkipLabel = styled.span`
  padding-right: ${({ theme }) => theme.spacing.sm};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 700;
  white-space: pre;

  ${cq.slim} {
    padding-right: 0;
    span {
      display: none;
    }
  }
`;
