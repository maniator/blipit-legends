import styled, { css, keyframes } from "styled-components";

import { cq } from "../containerQueries";
import { panelSurface } from "../shared.styles";

/** Wider than the card and the edge it stands from, so that it starts out of the picture. */
const AWAY = "360px";
/** Moves by `left` alone (see GraphicCard/styles.ts). */
const comeIn = keyframes`
  from { left: ${AWAY}; }
  to { left: 0; }
`;
const goOut = keyframes`
  from { left: 0; }
  to { left: ${AWAY}; }
`;

export const Card = styled.div<{
  /** Seconds until it comes in. Null stands still, for whoever asked for less motion. */
  $after: number | null;
  $leaving: boolean;
  $paused: boolean;
}>`
  ${panelSurface}
  position: relative;
  left: ${({ $leaving }) => ($leaving ? AWAY : 0)};
  display: flex;
  flex-shrink: 0;
  max-width: min(320px, 100%);
  overflow: hidden;
  border-radius: ${({ theme }) => theme.radii.lg};
  ${({ $after, $leaving, $paused }) =>
    $after !== null &&
    css`
      animation: ${$leaving ? goOut : comeIn} 0.45s ${$leaving ? "ease-in" : "ease-out"}
        ${$leaving ? 0 : $after}s backwards ${$paused ? "paused" : "running"};
    `}
`;

export const Picture = styled.svg`
  flex-shrink: 0;
  height: 64px;
  background: ${({ theme }) => theme.colors.accentPrimary};

  ${cq.phone} {
    height: 48px;
  }
`;

export const Words = styled.div`
  display: flex;
  flex-direction: column;
  justify-content: center;
  min-width: 0;
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.md};
  white-space: nowrap;
`;

export const Title = styled.div`
  font-size: ${({ theme }) => theme.fontSizes.f20};
  font-weight: 800;
  line-height: 1.2;
  text-transform: uppercase;

  ${cq.phone} {
    font-size: ${({ theme }) => theme.fontSizes.lg};
  }
`;

export const Airs = styled.div`
  color: ${({ theme }) => theme.colors.accentBright};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 600;

  ${cq.phone} {
    font-size: ${({ theme }) => theme.fontSizes.base};
  }
`;
