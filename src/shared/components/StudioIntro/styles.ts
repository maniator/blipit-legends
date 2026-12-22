import styled from "styled-components";

import { BACKDROP, INK } from "./bigChew";

export const LEAVING_MS = 250;

export const IntroDialog = styled.dialog<{ $leaving: boolean }>`
  position: fixed;
  inset: 0;
  width: 100%;
  height: 100dvh;
  max-width: none;
  max-height: none;
  margin: 0;
  padding: 0;
  border: 0;
  background: ${BACKDROP};
  opacity: ${({ $leaving }) => ($leaving ? 0 : 1)};
  transition: opacity ${LEAVING_MS}ms ease-out;

  &::backdrop {
    background: transparent;
  }
`;

export const SkipButton = styled.button`
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  padding: 0;
  border: 0;
  background: none;
  font: inherit;
  cursor: pointer;
  /* The button is the whole screen, so its hint shows the focus. */
  outline: none;

  &:focus-visible > span {
    outline: 2px solid ${INK};
  }
`;

export const Picture = styled.canvas`
  display: block;
  width: 100%;
  height: 100%;
`;

/** On a patch of the backdrop's color, which shows only where the bubble passes behind it. */
export const SkipHint = styled.span`
  position: absolute;
  left: 50%;
  transform: translateX(-50%);
  bottom: calc(${({ theme }) => theme.spacing.xxl} + env(safe-area-inset-bottom, 0px));
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.md};
  border-radius: ${({ theme }) => theme.radii.full};
  background: ${BACKDROP};
  color: ${INK};
  white-space: nowrap;
  font-size: ${({ theme }) => theme.fontSizes.md};
`;
