import { mq } from "@shared/utils/mediaQueries";
import styled, { css, keyframes } from "styled-components";

import type { TeamColors } from "@storage/types";

/** Team colors are data, not theme tokens: see "Color swatches" in the style guide. */
export const Card = styled.section<{ $colors: TeamColors; $ink: string }>`
  position: relative;
  overflow: hidden;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.md};
  padding: ${({ theme }) => theme.spacing.xxl};
  margin-bottom: ${({ theme }) => theme.spacing.lg};
  border: 1px solid ${({ theme }) => theme.colors.borderWhiteAlpha};
  border-bottom: ${({ theme }) => theme.spacing.sm} solid ${({ $colors }) => $colors.secondary};
  border-radius: ${({ theme }) => theme.radii.dialog};
  background: ${({ $colors }) => $colors.primary};
  color: ${({ $ink }) => $ink};
  forced-color-adjust: none;

  /* The app makes all text white, which can't be read on a pale team color. */
  * {
    color: inherit;
  }

  /* Pinstripes, as on a home uniform. */
  &::before {
    content: "";
    position: absolute;
    inset: 0;
    opacity: 0.07;
    background: repeating-linear-gradient(90deg, currentColor 0 1px, transparent 1px 18px);
  }

  ${mq.mobile} {
    padding: ${({ theme }) => theme.spacing.lg};
  }
`;

export const Words = styled.div`
  position: relative;
  flex: 1;
  min-width: 0;
`;

export const Eyebrow = styled.p`
  margin: 0 0 ${({ theme }) => theme.spacing.xs};
  font-size: ${({ theme }) => theme.fontSizes.body};
  font-weight: 600;
  overflow-wrap: anywhere;
  --icon-accent: currentColor;
`;

export const ChampionName = styled.h2`
  margin: 0 0 ${({ theme }) => theme.spacing.lg};
  font-size: ${({ theme }) => theme.fontSizes.displayMd};
  font-weight: 800;
  line-height: 1.05;
  overflow-wrap: anywhere;
  text-wrap: balance;
  /* Clear of the fixed bar when it is scrolled into view. */
  scroll-margin: ${({ theme }) => theme.spacing.xl};

  /* Focused by the page, not by the player. */
  &:focus {
    outline: none;
  }

  ${mq.mobile} {
    font-size: ${({ theme }) => theme.fontSizes.displaySm};
  }
`;

export const RecordRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => `${theme.spacing.sm} ${theme.spacing.xl}`};
  margin-bottom: ${({ theme }) => theme.spacing.md};
`;

export const RecordValue = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.fontSizes.h2};
  font-weight: 700;
  font-variant-numeric: tabular-nums;
`;

export const RecordLabel = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.fontSizes.sm};
`;

export const Story = styled.p`
  margin: ${({ theme }) => theme.spacing.xs} 0 0;
  font-size: ${({ theme }) => theme.fontSizes.body};
  overflow-wrap: anywhere;
`;

/** Outlined like a sticker, so that the cap also shows on a card of its own color. */
export const Uniform = styled.svg<{ $outline: string }>`
  position: relative;
  flex: none;
  width: 168px;
  overflow: visible;
  filter: ${({ $outline }) =>
    ["2px 0", "-2px 0", "0 2px", "0 -2px"]
      .map((offset) => `drop-shadow(${offset} 0 ${$outline})`)
      .join(" ")};
  transform: rotate(5deg);

  ${mq.mobile} {
    width: 96px;
    align-self: flex-start;
  }
`;

const fall = keyframes`
  from { transform: translateY(-20px) rotate(0deg); opacity: 1; }
  80% { opacity: 1; }
  to { transform: translateY(420px) rotate(540deg); opacity: 0; }
`;

/** Only for people who are fine with movement; nobody else sees any confetti. */
export const Confetti = styled.div`
  display: none;
  position: absolute;
  inset: 0;
  pointer-events: none;

  ${mq.motionOk} {
    display: block;
  }
`;

export const ConfettiPiece = styled.span<{ $piece: number; $team: string }>`
  position: absolute;
  top: 0;
  width: 7px;
  height: 12px;
  opacity: 0;
  animation: ${fall} 2.6s ease-in both;
  ${({ $piece, $team, theme }) => css`
    left: ${($piece * 37) % 100}%;
    background: ${[$team, theme.colors.accentBright, theme.colors.textPrimary][$piece % 3]};
    animation-delay: ${($piece * 0.23) % 1.4}s;
  `}
`;
