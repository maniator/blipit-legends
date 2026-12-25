import { StatsTable, Td, Th } from "@feat/careerStats/styles";
import { TeamTd, TeamTh } from "@feat/gameplay/components/LineScore/styles";
import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export const PageTitle = styled.h1`
  font-size: ${({ theme }) => theme.fontSizes.h2};
  color: ${({ theme }) => theme.colors.textPrimary};
  margin: 0 0 ${({ theme }) => theme.spacing.xs};
`;

export const GameMeta = styled.p`
  color: ${({ theme }) => theme.colors.textHint};
  font-size: ${({ theme }) => theme.fontSizes.body};
  margin: 0 0 ${({ theme }) => theme.spacing.md};
`;

/** Long extra-inning games scroll sideways. */
export const LineScoreScroller = styled.div`
  flex: none;
  overflow-x: auto;
`;

/** Sideways phones show full names here, which the live line score doesn't. */
export const LineScoreTeamTh = styled(TeamTh)`
  ${mq.phoneLandscape} {
    max-width: 160px;
  }
`;

export const LineScoreTeamTd = styled(TeamTd)`
  ${mq.phoneLandscape} {
    max-width: 160px;
  }
`;

export const FinalScore = styled.p`
  color: ${({ theme }) => theme.colors.accentPrimary};
  font-size: ${({ theme }) => theme.fontSizes.h2};
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  margin: 0 0 ${({ theme }) => theme.spacing.md};
`;

/** Says what was not saved with an older game. */
export const MissingNote = styled.p`
  color: ${({ theme }) => theme.colors.textBody};
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderPanel};
  border-radius: ${({ theme }) => theme.radii.md};
  font-size: ${({ theme }) => theme.fontSizes.body};
  margin: ${({ theme }) => theme.spacing.md} 0 0;
  padding: ${({ theme }) => theme.spacing.md};
`;

export const PitcherResults = styled.dl`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.xl};
  font-size: ${({ theme }) => theme.fontSizes.body};
  margin: ${({ theme }) => theme.spacing.md} 0 0;

  > div {
    display: flex;
    gap: ${({ theme }) => theme.spacing.s6};
  }

  dt {
    color: ${({ theme }) => theme.colors.textHint};
  }

  dd {
    color: ${({ theme }) => theme.colors.textBody};
    margin: 0;
  }
`;

export const TeamSection = styled.section`
  margin-top: ${({ theme }) => theme.spacing.xxxl};
`;

export const TeamHeading = styled.h2`
  color: ${({ theme }) => theme.colors.textPrimary};
  font-size: ${({ theme }) => theme.fontSizes.h3};
  margin: 0 0 ${({ theme }) => theme.spacing.sm};
`;

/** Few enough columns to fit an upright phone without scrolling sideways. */
export const BoxTable = styled(StatsTable)`
  min-width: 0;
  margin-bottom: ${({ theme }) => theme.spacing.md};
  font-variant-numeric: tabular-nums;
`;

export const NameTh = styled(Th)`
  width: 100%;
  padding-left: 0;
`;

export const NumberTh = styled(Th)`
  text-align: right;
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.s6};
`;

export const NameTd = styled(Td)<{ $indented?: boolean }>`
  padding-left: ${({ theme, $indented }) => ($indented ? theme.spacing.md : 0)};
  white-space: normal;
`;

export const NumberTd = styled(Td)`
  text-align: right;
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.s6};
`;

/** A pitcher's result in the game, such as (W). */
export const PitcherMark = styled.span`
  color: ${({ theme }) => theme.colors.accentPrimary};
  white-space: nowrap;
`;

/** Extra-base hits, errors and the like, under the batting table. */
export const BoxNotes = styled.p`
  color: ${({ theme }) => theme.colors.textBody};
  font-size: ${({ theme }) => theme.fontSizes.base};
  line-height: 1.5;
  margin: 0 0 ${({ theme }) => theme.spacing.md};
`;
