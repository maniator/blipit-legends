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
  /* Whoever the camera is on stands in the middle, so cards end before it. */
  max-width: min(36cqw, 520px);
  overflow: hidden;
  border-radius: ${({ theme }) => theme.radii.lg};

  /* The opening shot is of the park, with nobody in the middle of it yet. */
  &[data-kind="title"] {
    max-width: min(60cqw, 520px);
  }
  /* Shown before the first pitch only, and nine names need the room. */
  &[data-kind="lineup"] {
    max-width: min(52cqw, 520px);
  }
  && {
    ${cq.narrow} {
      max-width: 100%;
    }
  }
  /* The page says this below the picture. */
  &[data-kind="matchup"] {
    ${cq.narrowInPage} {
      display: none;
    }
  }
  ${({ $still }) =>
    !$still &&
    css`
      animation: ${enter} 0.25s ease-out;
    `}
`;

export const TeamBand = styled.div<{ $color: string; $ink: string }>`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  min-width: 44px;
  padding: 0 ${({ theme }) => theme.spacing.sm};
  background: ${({ $color }) => $color};
  color: ${({ $ink }) => $ink};
  font-size: ${({ theme }) => theme.fontSizes.lg};
  font-weight: 800;
`;

/** What a board is about, under the team it belongs to. */
export const BandNote = styled.span`
  color: inherit;
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: 600;
  line-height: 1.2;
  white-space: nowrap;
`;

export const Body = styled.div`
  min-width: 0;
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.sm};
`;

/** What happened and the one thing to add to it. */
export const Headline = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  column-gap: ${({ theme }) => theme.spacing.sm};
`;

export const Title = styled.div<{ $large: boolean }>`
  font-size: ${({ $large, theme }) => ($large ? theme.fontSizes.f20 : theme.fontSizes.lg)};
  font-weight: 800;
  line-height: 1.2;
`;

export const Detail = styled.div`
  color: ${({ theme }) => theme.colors.textBody};
  font-size: ${({ theme }) => theme.fontSizes.md};
  overflow-wrap: anywhere;

  ${cq.phone} {
    font-size: ${({ theme }) => theme.fontSizes.base};
  }
`;

export const People = styled.div`
  display: flex;
  flex-wrap: wrap;
  column-gap: ${({ theme }) => theme.spacing.lg};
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

export const PersonLine = styled.span`
  margin-left: ${({ theme }) => theme.spacing.s6};
  color: ${({ theme }) => theme.colors.textBody};
  font-size: ${({ theme }) => theme.fontSizes.base};

  ${cq.phone} {
    display: none;
  }
`;
