import styled, { css, keyframes } from "styled-components";

/* Moves by `left` alone: animating transform or opacity over the 3D picture freezes it for about
   0.3 s in Chrome on Windows. */
const comeIn = keyframes`
  from { left: -160%; }
  to { left: -30%; }
`;
const goOut = keyframes`
  from { left: -30%; }
  to { left: 110%; }
`;

export const Curtain = styled.div`
  position: absolute;
  inset: 0;
  overflow: hidden;
  pointer-events: none;
`;

/** Wide enough to hide the whole picture at the moment it changes. */
export const Band = styled.div<{
  $color: string;
  $edge: string;
  $ink: string;
  $leaving: boolean;
  $there: boolean;
}>`
  position: absolute;
  top: 0;
  bottom: 0;
  left: ${({ $leaving }) => ($leaving ? "110%" : "-30%")};
  display: grid;
  place-items: center;
  width: 160%;
  box-sizing: border-box;
  background: ${({ $color, $edge }) =>
    `linear-gradient(100deg, ${$edge} 16%, ${$color} 16.2%, ${$color} 83.8%, ${$edge} 84%)`};
  clip-path: polygon(12% 0, 100% 0, 88% 100%, 0 100%);
  color: ${({ $ink }) => $ink};
  font-family: ${({ theme }) => theme.fonts.sans};
  font-size: clamp(48px, 14vmin, 150px);
  font-weight: 900;
  letter-spacing: 0.04em;
  ${({ $leaving, $there }) =>
    $leaving
      ? css`
          animation: ${goOut} 0.35s ease-in;
        `
      : !$there &&
        css`
          animation: ${comeIn} 0.35s ease-out;
        `}
`;
