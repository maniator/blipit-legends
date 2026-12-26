import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

/** In short landscape the TV picture gets the first screen. The header follows the picture
 * in the same scroller as the page controls. Full screen still belongs to the stage. */
export const Shell = styled.div`
  display: contents;
  ${mq.phoneLandscape} {
    &:has(> main > [data-testid="broadcast-stage"]) {
      display: flex;
      flex-direction: column;
      height: 100dvh;
      overflow: hidden auto;
      overflow-anchor: none;
      > header {
        position: static;
        flex: none;
      }
      > main {
        display: contents;
      }
      > main > [data-testid="broadcast-stage"] {
        order: -1;
      }
    }
  }
`;

export const BrandLockup = styled.span`
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  img {
    object-fit: contain;
  }
  ${mq.mobile} {
    gap: ${({ theme }) => theme.spacing.xs};
    img {
      width: 36px;
      height: 36px;
    }
  }
`;

export const AppVolumeBar = styled.div`
  grid-column: 1/-1;
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.lg};
  label {
    font-size: ${({ theme }) => theme.fontSizes.sub};
  }
  button,
  input {
    min-height: ${({ theme }) => theme.sizes.btnLg};
  }
  button {
    min-width: ${({ theme }) => theme.sizes.btnLg};
  }
  input {
    width: 112px;
  }
  ${mq.phone} {
    display: grid;
    gap: 0;
    input {
      flex: 1;
      min-width: 0;
    }
  }
`;

export const UpdateArea = styled.div`
  position: fixed;
  bottom: calc(${({ theme }) => theme.spacing.sm} + env(safe-area-inset-bottom));
  right: max(${({ theme }) => theme.spacing.lg}, env(safe-area-inset-right));
  z-index: 20;
  &:empty {
    display: none;
  }
`;
