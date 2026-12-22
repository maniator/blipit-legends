import styled, { css, keyframes } from "styled-components";

import { cq } from "../containerQueries";
import { panelSurface } from "../shared.styles";

/* Nothing over the 3D picture may animate transform or opacity: either one freezes the picture
   for about 0.3 s in Chrome on Windows. */
const enter = keyframes`
  from { left: -16px; }
  to { left: 0; }
`;

export const Card = styled.div<{ $still: boolean }>`
  ${panelSurface}
  position: relative;
  display: flex;
  width: fit-content;
  max-width: min(100%, 520px);
  overflow: hidden;
  border-radius: ${({ theme }) => theme.radii.lg};
  ${({ $still }) =>
    !$still &&
    css`
      animation: ${enter} 0.25s ease-out;
    `}
`;

export const TeamBand = styled.div<{ $color: string; $ink: string }>`
  display: flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  min-width: 52px;
  padding: 0 ${({ theme }) => theme.spacing.sm};
  background: ${({ $color }) => $color};
  color: ${({ $ink }) => $ink};
  font-size: ${({ theme }) => theme.fontSizes.lg};
  font-weight: 800;
`;

export const Body = styled.div`
  min-width: 0;
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.md};

  ${cq.squat} {
    padding: ${({ theme }) => theme.spacing.xxs} ${({ theme }) => theme.spacing.sm};
  }
`;

export const Title = styled.div<{ $large: boolean }>`
  font-size: ${({ $large, theme }) => ($large ? theme.fontSizes.xxl : theme.fontSizes.lg)};
  font-weight: 800;
  line-height: 1.2;
`;

export const Detail = styled.div`
  color: ${({ theme }) => theme.colors.textBody};
  font-size: ${({ theme }) => theme.fontSizes.md};
  overflow-wrap: anywhere;
`;

export const People = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.xl};
  margin-top: ${({ theme }) => theme.spacing.xs};

  ${cq.narrow} {
    flex-direction: column;
  }
`;

export const Person = styled.div`
  min-width: 0;
  font-size: ${({ theme }) => theme.fontSizes.md};
  overflow-wrap: anywhere;
`;

export const PersonRole = styled.span`
  margin-right: ${({ theme }) => theme.spacing.s6};
  color: ${({ theme }) => theme.colors.textScoreHeader};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: 700;
`;

export const PersonLine = styled.div`
  color: ${({ theme }) => theme.colors.textBody};
  font-size: ${({ theme }) => theme.fontSizes.base};
`;
