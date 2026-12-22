import { mq } from "@shared/utils/mediaQueries";
import { Link } from "react-router";
import styled, { css } from "styled-components";

const card = css`
  display: block;
  height: 100%;
  box-sizing: border-box;
  padding: ${({ theme }) => theme.spacing.md};
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderCard};
  border-radius: ${({ theme }) => theme.radii.card};
  color: ${({ theme }) => theme.colors.textBody};
  text-decoration: none;

  ${mq.canHover} {
    &:hover {
      border-color: ${({ theme }) => theme.colors.accentPrimary};
    }
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

export const SectionHeading = styled.h2`
  margin: ${({ theme }) => `${theme.spacing.xxl} 0 ${theme.spacing.md}`};
  font-size: ${({ theme }) => theme.fontSizes.h3};
  color: ${({ theme }) => theme.colors.textPrimary};
`;

export const LeaderGrid = styled.ul`
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.sm};
  margin: 0;
  padding: 0;
  list-style: none;

  ${mq.mobile} {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
`;

export const LeaderLink = styled(Link)`
  ${card}
`;

export const LeaderLabel = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.fontSizes.base};
  color: ${({ theme }) => theme.colors.textMuted};
`;

export const LeaderValue = styled.p`
  margin: ${({ theme }) => theme.spacing.xxs} 0;
  font-size: ${({ theme }) => theme.fontSizes.title};
  font-weight: 800;
  line-height: 1.1;
  font-variant-numeric: tabular-nums;
  color: ${({ theme }) => theme.colors.accentPrimary};
`;

export const LeaderName = styled.p`
  margin: 0 0 ${({ theme }) => theme.spacing.xs};
  font-size: ${({ theme }) => theme.fontSizes.body};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textPrimary};
  overflow-wrap: anywhere;
`;

export const Tied = styled.span`
  font-weight: 400;
  color: ${({ theme }) => theme.colors.textMuted};
`;

export const LeaderTeam = styled.p`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.xs};
  margin: 0;
  font-size: ${({ theme }) => theme.fontSizes.base};
`;

export const GameList = styled.ul`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.sm};
  margin: 0;
  padding: 0;
  list-style: none;

  ${mq.mobile} {
    grid-template-columns: minmax(0, 1fr);
  }
`;

export const GameLink = styled(Link)`
  ${card}
`;

export const GameKind = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.accentPrimary};
`;

export const GameScore = styled.p`
  margin: ${({ theme }) => theme.spacing.xxs} 0;
  font-size: ${({ theme }) => theme.fontSizes.bodyXl};
  font-weight: 600;
  color: ${({ theme }) => theme.colors.textPrimary};
  overflow-wrap: anywhere;
`;

export const GameNote = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.fontSizes.base};
  color: ${({ theme }) => theme.colors.textMuted};
`;

export const Note = styled.p`
  margin: ${({ theme }) => theme.spacing.sm} 0 0;
  font-size: ${({ theme }) => theme.fontSizes.base};
  color: ${({ theme }) => theme.colors.textMuted};
`;

export const Loading = styled.p`
  color: ${({ theme }) => theme.colors.textHint};
  font-size: ${({ theme }) => theme.fontSizes.body};
`;
