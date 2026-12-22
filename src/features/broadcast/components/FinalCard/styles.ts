import styled from "styled-components";

import { panelSurface } from "../shared.styles";

export const Card = styled.section`
  ${panelSurface}
  pointer-events: auto;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.md};
  width: min(100%, 620px);
  max-height: 100%;
  overflow-y: auto;
  padding: ${({ theme }) => theme.spacing.lg};
  border-radius: ${({ theme }) => theme.radii.xl};

  > * {
    flex-shrink: 0;
  }
`;

export const Heading = styled.h2`
  margin: 0;
  font-size: ${({ theme }) => theme.fontSizes.xxl};
  line-height: 1.2;
  overflow-wrap: anywhere;
`;

export const Star = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.fontSizes.md};

  strong {
    color: ${({ theme }) => theme.colors.accentBright};
  }
`;

/** Always in sight, while the rest of a card too tall for the stage scrolls behind it. */
export const Actions = styled.div`
  position: sticky;
  bottom: ${({ theme }) => `-${theme.spacing.lg}`};
  margin: ${({ theme }) => `0 -${theme.spacing.lg} -${theme.spacing.lg}`};
  padding: ${({ theme }) => `${theme.spacing.xs} ${theme.spacing.lg} ${theme.spacing.lg}`};
  background: ${({ theme }) => theme.colors.bgSurface};
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.sm};
`;
