import { Link } from "react-router";
import styled, { css } from "styled-components";

export const Card = styled.section`
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderAccent};
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => theme.spacing.lg};
  margin-bottom: ${({ theme }) => theme.spacing.xl};
`;

export const CardTitle = styled.h2`
  font-size: ${({ theme }) => theme.fontSizes.h2};
  color: ${({ theme }) => theme.colors.textPrimary};
  margin: 0 0 ${({ theme }) => theme.spacing.xs};
`;

export const Standing = styled.p`
  font-size: ${({ theme }) => theme.fontSizes.body};
  color: ${({ theme }) => theme.colors.textBody};
  margin: 0 0 ${({ theme }) => theme.spacing.md};
`;

export const Games = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0;
`;

export const Game = styled.li`
  border-top: 1px solid ${({ theme }) => theme.colors.borderFormAlpha30};
  color: ${({ theme }) => theme.colors.textBody};
  font-size: ${({ theme }) => theme.fontSizes.body};
`;

const row = css`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  min-height: ${({ theme }) => theme.sizes.btnLg};
`;

export const GameLine = styled.div`
  ${row}
`;

export const GameResultLink = styled(Link)`
  ${row}
  color: ${({ theme }) => theme.colors.textPrimary};
  text-decoration: none;

  &:hover {
    text-decoration: underline;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

export const GameName = styled.span`
  color: ${({ theme }) => theme.colors.textHint};
  min-width: 4.5em;
`;

export const Arrow = styled.span`
  margin-left: auto;
  color: ${({ theme }) => theme.colors.textHint};
`;

export const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.md};
  padding-bottom: ${({ theme }) => theme.spacing.md};
`;

export const Problem = styled.p`
  color: ${({ theme }) => theme.colors.textDanger};
  font-size: ${({ theme }) => theme.fontSizes.body};
  margin: 0 0 ${({ theme }) => theme.spacing.md};
`;

export const MvpLine = styled.p`
  border-top: 1px solid ${({ theme }) => theme.colors.borderFormAlpha30};
  color: ${({ theme }) => theme.colors.textBody};
  font-size: ${({ theme }) => theme.fontSizes.body};
  margin: 0;
  padding-top: ${({ theme }) => theme.spacing.md};
`;

export const MvpLink = styled(Link)`
  color: ${({ theme }) => theme.colors.accentPrimary};
  font-weight: 600;
`;
