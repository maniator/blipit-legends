import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export const StageFrame = styled.section<{ $fills: boolean }>`
  position: relative;
  width: 100%;
  aspect-ratio: 16 / 9;
  max-height: 78dvh;
  overflow: hidden;
  background: ${({ theme }) => theme.colors.bgVoid};
  border-radius: ${({ theme }) => theme.radii.md};

  ${mq.portraitNotMobile} {
    aspect-ratio: 1;
    max-height: 62dvh;
  }

  ${mq.mobile} {
    aspect-ratio: 4 / 5;
    max-height: 60dvh;
    border-radius: 0;
  }

  /* Everything below the one line of page controls. */
  ${mq.phoneLandscape} {
    flex-shrink: 0;
    aspect-ratio: auto;
    height: calc(100dvh - 52px);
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
