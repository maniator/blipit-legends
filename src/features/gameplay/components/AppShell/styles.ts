import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export const Wordmark = styled.span`
  display: inline-flex;
  align-items: center;
  gap: 0.17em;
  white-space: nowrap;
  color: ${({ theme }) => theme.colors.brandCream};
  font: italic 800 ${({ theme }) => theme.fontSizes.displaySm} / 1
    ${({ theme }) => theme.fonts.heading};
  text-transform: uppercase;
  letter-spacing: -0.025em;
  em {
    color: ${({ theme }) => theme.colors.brandMustard};
    font: inherit;
  }
  img {
    object-fit: contain;
  }
  ${mq.mobile} {
    font-size: ${({ theme }) => theme.fontSizes.h2};
    img {
      width: 30px;
      height: 30px;
    }
  }
  ${mq.phone} {
    font-size: min(6.25vw, ${({ theme }) => theme.fontSizes.heading});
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
