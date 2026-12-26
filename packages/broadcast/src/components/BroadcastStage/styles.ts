import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export const StageFrame = styled.section<{ $fills: boolean; $radio: boolean }>`
  position: relative;
  flex-shrink: 0;
  width: 100%;
  aspect-ratio: 16 / 9;
  /* Reserve the view switcher and page padding below the measured header.
   * On a very short desktop the page can scroll, but the TV still needs its controls. */
  max-height: min(78dvh, max(300px, calc(${({ theme }) => theme.sizes.page} - 84px)));
  overflow: hidden;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-radius: ${({ theme }) => theme.radii.md};

  ${mq.portraitNotMobile} {
    aspect-ratio: 1;
    max-height: 62dvh;
  }

  ${mq.mobile} {
    aspect-ratio: ${({ $radio }) => ($radio ? "1" : "4 / 5")};
    min-height: min(400px, calc(100dvh - 24px));
    max-height: 60dvh;
    border-radius: 0;
  }

  /* All the height there is, less a strip of page to show that it scrolls and to scroll it by. */
  ${mq.phoneLandscape} {
    aspect-ratio: auto;
    height: calc(100dvh - 24px);
    min-height: 0;
    max-height: none;
    border-radius: 0;
  }

  &:fullscreen {
    width: 100%;
    height: 100%;
    max-height: none;
    border-radius: 0;
  }

  ${({ $fills }) =>
    $fills &&
    `
    && {
      position: fixed;
      inset: 0;
      z-index: 1000;
      width: 100%;
      height: 100dvh;
      max-height: none;
      aspect-ratio: auto;
      border-radius: 0;
    }
  `}
`;

export const Loading = styled.div`
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  gap: ${({ theme }) => theme.spacing.md};
  text-align: center;
  color: ${({ theme }) => theme.colors.textPrimary};
  background: ${({ theme }) => theme.colors.bgVoid};
`;
