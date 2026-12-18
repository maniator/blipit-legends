import styled, { css } from "styled-components";

import { FIELD_HEIGHT, SCORE_HEIGHT, WIDTH } from "./layout";

export const Player = styled.section<{ $external: boolean; $top: boolean }>`
  position: fixed;
  z-index: 30;
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: stretch;
  overflow: auto;
  color: ${({ theme }) => theme.colors.textPrimary};
  background: ${({ theme }) => theme.colors.bgGame};
  font: ${({ theme }) => theme.fontSizes.base} ${({ theme }) => theme.fonts.sans};
  ${({ $external, $top }) =>
    $external
      ? css`
          inset: 0;
          height: 100dvh;
          width: 100vw;
        `
      : css`
          right: max(${({ theme }) => theme.spacing.sm}, env(safe-area-inset-right));
          ${$top ? "top" : "bottom"}:max(${({ theme }) =>
            theme.spacing.sm},env(safe-area-inset-${$top ? "top" : "bottom"}));
          max-height: calc(100dvh - 2 * ${({ theme }) => theme.spacing.sm});
          width: min(360px, calc(100vw - 2 * ${({ theme }) => theme.spacing.sm}), max(250px, 65vw));
          border: 1px solid ${({ theme }) => theme.colors.borderForm};
          border-radius: ${({ theme }) => theme.radii.card};
          box-shadow: 0 4px 16px ${({ theme }) => theme.colors.shadowDark};
        `}
`;

export const PictureHost = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  min-height: 0;
  flex: 1 1 auto;
  aspect-ratio: ${WIDTH} / ${FIELD_HEIGHT + SCORE_HEIGHT};
  & canvas {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
`;

export const Transport = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: space-evenly;
  align-items: center;
  background: ${({ theme }) => theme.colors.bgSurface};
  & button {
    display: grid;
    place-items: center;
    box-sizing: border-box;
    min-width: ${({ theme }) => theme.sizes.btnLg};
    min-height: ${({ theme }) => theme.sizes.btnLg};
    padding: ${({ theme }) => theme.spacing.xs};
    color: inherit;
    border: none;
    background: transparent;
    cursor: pointer;
    &:hover {
      background: ${({ theme }) => theme.colors.bgInput};
    }
    &:focus-visible {
      outline: 2px solid ${({ theme }) => theme.colors.accentBright};
      outline-offset: -2px;
    }
    &:disabled {
      cursor: default;
      color: ${({ theme }) => theme.colors.textDimmer};
    }
  }
`;

export const Notice = styled.div`
  color: ${({ theme }) => theme.colors.textBody};
  text-align: center;
  padding: ${({ theme }) => theme.spacing.xs};
`;
export const DecisionButton = styled.button`
  flex-shrink: 0;
  cursor: pointer;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: ${({ theme }) => theme.spacing.xs};
  background: ${({ theme }) => theme.colors.accentBright};
  color: ${({ theme }) => theme.colors.btnPrimaryText};
  font: inherit;
  font-weight: bold;
  border: none;
  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.btnPrimaryText};
    outline-offset: -4px;
  }
`;
