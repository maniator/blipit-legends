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
  $leaving: boolean;
  $there: boolean;
}>`
  position: absolute;
  top: 0;
  bottom: 0;
  left: ${({ $leaving }) => ($leaving ? "110%" : "-30%")};
  display: grid;
  /* Without this the row grows to the logo's own height, and the logo sits low on wide screens. */
  grid-template-rows: 100%;
  place-items: center;
  width: 160%;
  box-sizing: border-box;
  background: ${({ theme: { colors } }) => `linear-gradient(100deg,
    ${colors.brandCream} 14.5%, ${colors.brandMustard} 14.6% 16%, ${colors.brandTomato} 16.1% 17.5%,
    ${colors.brandTeal} 17.6% 82.4%,
    ${colors.brandTomato} 82.5% 83.9%, ${colors.brandMustard} 84% 85.4%, ${colors.brandCream} 85.5%)`};
  clip-path: polygon(12% 0, 100% 0, 88% 100%, 0 100%);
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

export const Logo = styled.img`
  /* Of the band, which is wider than the picture. */
  width: 34%;
  height: 46%;
  object-fit: contain;
`;
