import { PlayLink } from "@feat/leagues/components/NextSeasonButton/styles";
import { mq } from "@shared/utils/mediaQueries";
import { smallTextOn } from "@shared/utils/teamColors";
import styled from "styled-components";

import type { TeamColors } from "@storage/types";

export const Card = styled.section`
  overflow: hidden;
  border: 1px solid ${({ theme }) => theme.colors.borderCard};
  border-radius: ${({ theme }) => theme.radii.dialog};
  background: ${({ theme }) => theme.colors.bgSurface};

  & + & {
    margin-top: ${({ theme }) => theme.spacing.lg};
  }
`;

/** Team colors are data, not theme tokens: see "Color swatches" in the style guide. */
export const Band = styled.div<{ $colors: TeamColors | null }>`
  position: relative;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.md};
  padding: ${({ theme }) => theme.spacing.lg};
  border-bottom: ${({ theme }) => theme.spacing.xs} solid
    ${({ $colors, theme }) => $colors?.secondary ?? theme.colors.brandMustard};
  background: ${({ $colors, theme }) => $colors?.primary ?? theme.colors.brandTeal};
  color: ${({ $colors, theme }) =>
    $colors ? smallTextOn($colors.primary) : theme.colors.brandCream};
  forced-color-adjust: none;
  --icon-accent: currentColor;

  /* The app makes all text white, which can't be read on a pale team color. */
  * {
    color: inherit;
  }

  /* Pinstripes, as on the champion's card. */
  &::before {
    content: "";
    position: absolute;
    inset: 0;
    opacity: 0.07;
    background: repeating-linear-gradient(90deg, currentColor 0 1px, transparent 1px 18px);
    /* Not behind the words. */
    mask-image: linear-gradient(90deg, transparent 50%, black);
  }

  > * {
    position: relative;
    flex: none;
  }
`;

export const BandText = styled.div`
  && {
    flex: 1;
  }
  min-width: 0;
`;

export const LeagueName = styled.h3`
  margin: 0 0 ${({ theme }) => theme.spacing.xs};
  font-size: ${({ theme }) => theme.fontSizes.h2};
  font-weight: 800;
  line-height: 1.15;
  overflow-wrap: anywhere;
  text-wrap: balance;
`;

export const Place = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.fontSizes.body};
  overflow-wrap: anywhere;
`;

export const Body = styled.div`
  padding: ${({ theme }) => theme.spacing.lg};
`;

export const ProgressRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: ${({ theme }) => `${theme.spacing.xxs} ${theme.spacing.md}`};
  margin-bottom: ${({ theme }) => theme.spacing.sm};
  font-size: ${({ theme }) => theme.fontSizes.body};

  > span {
    color: ${({ theme }) => theme.colors.textMuted};
  }
`;

export const ProgressBar = styled.progress`
  display: block;
  width: 100%;
  height: 6px;
  appearance: none;
  border: none;
  border-radius: ${({ theme }) => theme.radii.sm};
  background: ${({ theme }) => theme.colors.bgFormAlpha40};

  &::-webkit-progress-bar {
    background: ${({ theme }) => theme.colors.bgFormAlpha40};
    border-radius: ${({ theme }) => theme.radii.sm};
  }

  &::-webkit-progress-value {
    background: ${({ theme }) => theme.colors.accentPrimary};
    border-radius: ${({ theme }) => theme.radii.sm};
  }

  &::-moz-progress-bar {
    background: ${({ theme }) => theme.colors.accentPrimary};
    border-radius: ${({ theme }) => theme.radii.sm};
  }

  @media (forced-colors: active) {
    border: 1px solid CanvasText;

    &::-webkit-progress-value {
      background: Highlight;
      forced-color-adjust: none;
    }
  }
`;

/** Which series a pair of teams plays. */
export const RoundName = styled.span`
  flex-basis: 100%;
  text-align: center;
`;

export const ListHeading = styled.h4`
  margin: ${({ theme }) => `${theme.spacing.lg} 0 ${theme.spacing.sm}`};
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textMuted};
`;

export const MatchupList = styled.ul`
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));
  gap: ${({ theme }) => theme.spacing.sm};

  ${mq.mobile} {
    grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
  }

  margin: 0;
  padding: 0;
  list-style: none;
`;

export const Matchup = styled.li`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.xs};
  padding: ${({ theme }) => `${theme.spacing.sm} ${theme.spacing.xs}`};
  border-radius: ${({ theme }) => theme.radii.lg};
  background: ${({ theme }) => theme.colors.bgFormAlpha15};

  > span {
    color: ${({ theme }) => theme.colors.textMuted};
    font-size: ${({ theme }) => theme.fontSizes.md};
  }

  ${mq.notMobile} {
    gap: ${({ theme }) => theme.spacing.md};
  }
`;

export const Side = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.xs};
  font-weight: 700;
  font-variant-numeric: tabular-nums;

  ${mq.mobile} {
    font-size: ${({ theme }) => theme.fontSizes.md};
  }
`;

export const Table = styled.ol`
  margin: 0;
  padding: 0;
  list-style: none;
`;

export const Row = styled.li<{ $isManaged: boolean }>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  padding: ${({ theme }) => theme.spacing.s6} ${({ theme }) => theme.spacing.sm};
  border-radius: ${({ theme }) => theme.radii.sm};
  font-size: ${({ theme }) => theme.fontSizes.body};
  background: ${({ $isManaged, theme }) =>
    $isManaged ? theme.colors.chipAccentBg : "transparent"};
`;

export const Rank = styled.span`
  width: 1.4em;
  color: ${({ theme }) => theme.colors.textMuted};
  font-variant-numeric: tabular-nums;
`;

export const TeamCell = styled.span`
  display: flex;
  flex: 1;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  min-width: 0;
  overflow-wrap: anywhere;
`;

export const Record = styled.span`
  font-weight: 700;
  font-variant-numeric: tabular-nums;
`;

export const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  margin-top: ${({ theme }) => theme.spacing.lg};

  /* Abandoning the season, away from going on with it. */
  ${mq.notMobile} {
    > button {
      margin-left: auto;
    }
  }
`;

export const ContinueLink = styled(PlayLink)`
  ${mq.mobile} {
    flex-basis: 100%;
  }
`;
