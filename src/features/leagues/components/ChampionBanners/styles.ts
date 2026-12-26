import { mq } from "@shared/utils/mediaQueries";
import { Link } from "react-router";
import styled, { css } from "styled-components";

import type { TeamColors } from "@storage/types";

export const Rafters = styled.ul`
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(96px, 1fr));
  gap: ${({ theme }) => `${theme.spacing.xl} ${theme.spacing.md}`};
  margin: 0;
  padding: ${({ theme }) => theme.spacing.md} 0 0;
  border-top: ${({ theme }) => theme.spacing.xs} solid ${({ theme }) => theme.colors.borderForm};
  list-style: none;
`;

export const BannerLink = styled(Link)`
  display: block;
  text-align: center;
  text-decoration: none;

  ${mq.canHover} {
    &:hover p {
      text-decoration: underline;
    }
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
    border-radius: ${({ theme }) => theme.radii.sm};
  }
`;

const cloth = css`
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.xs};
  width: 88px;
  height: 128px;
  margin: 0 auto ${({ theme }) => theme.spacing.sm};
  padding: ${({ theme }) => theme.spacing.lg} ${({ theme }) => theme.spacing.xs} 0;
`;

/** Team colors are data, not theme tokens: see "Color swatches" in the style guide. */
export const Banner = styled.div<{ $colors: TeamColors; $ink: string }>`
  ${cloth}
  forced-color-adjust: none;
  --icon-accent: currentColor;
  color: ${({ $ink }) => $ink};

  /* The app makes all text white, which can't be read on a pale team color. */
  * {
    color: inherit;
  }

  background: linear-gradient(
    ${({ $colors }) => `${$colors.secondary} 0 7px, ${$colors.primary} 7px`}
  );
  /* The two tails of a pennant. */
  clip-path: polygon(0 0, 100% 0, 100% 100%, 50% 84%, 0 100%);
`;

export const BannerTeam = styled.span`
  max-width: 100%;
  overflow: hidden;
  font-size: ${({ theme }) => theme.fontSizes.xxl};
  font-weight: 800;
  line-height: 1;
`;

export const BannerRecord = styled.span`
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 600;
`;

export const EmptyBanner = styled.span`
  ${cloth}
  justify-content: center;
  padding-top: 0;
  border: 2px dashed ${({ theme }) => theme.colors.accentPrimary};
  border-radius: ${({ theme }) => theme.radii.sm};
  color: ${({ theme }) => theme.colors.accentPrimary};
  --icon-accent: currentColor;
  text-align: center;
  font-size: ${({ theme }) => theme.fontSizes.body};
  font-weight: 700;
`;

export const BannerSeason = styled.p`
  display: block;
  margin: 0;
  text-align: center;
  font-size: ${({ theme }) => theme.fontSizes.base};
  color: ${({ theme }) => theme.colors.textBody};
  overflow-wrap: anywhere;
`;

export const BannerDate = styled.p`
  display: block;
  margin: ${({ theme }) => theme.spacing.xxs} 0 0;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textMuted};
`;

/** The whole spot, words below it included, so that it is as easy to hit as a banner. */
export const NextBannerButton = styled.button`
  display: block;
  width: 100%;
  padding: 0;
  border: none;
  background: none;
  font: inherit;
  text-align: center;
  cursor: pointer;

  ${mq.canHover} {
    &:hover:not(:disabled) ${EmptyBanner} {
      background: ${({ theme }) => theme.colors.bgFormAlpha15};
    }
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
    border-radius: ${({ theme }) => theme.radii.sm};
  }

  &:disabled {
    cursor: not-allowed;
  }

  &:disabled ${EmptyBanner} {
    opacity: 0.5;
  }
`;

export const ProblemRow = styled.li`
  grid-column: 1 / -1;
  grid-row: 1;
`;
