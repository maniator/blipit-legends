import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export const LeagueList = styled.ul`
  display: grid;
  gap: ${({ theme }) => theme.spacing.sm};
  margin: 0;
  padding: 0;
  list-style: none;
`;

export const League = styled.li`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  padding: ${({ theme }) => theme.spacing.md};
  border: 1px solid ${({ theme }) => theme.colors.borderCard};
  border-radius: ${({ theme }) => theme.radii.card};
  background: ${({ theme }) => theme.colors.bgSurface};
`;

export const Words = styled.div`
  flex: 1 1 160px;
  min-width: 0;
  overflow-wrap: anywhere;

  p {
    margin: 0;
    font-size: ${({ theme }) => theme.fontSizes.body};
    color: ${({ theme }) => theme.colors.textMuted};
  }
`;

export const Name = styled.h3`
  margin: 0;
  font-size: ${({ theme }) => theme.fontSizes.bodyLg};
  color: ${({ theme }) => theme.colors.textPrimary};

  &:focus {
    outline: none;
  }
`;

export const Buttons = styled.div`
  display: flex;
  flex: 1 1 220px;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: ${({ theme }) => theme.spacing.sm};

  /* The same in every row, also with the longer "Start season 2 over". */
  ${mq.notMobile} {
    flex: 0 0 330px;
  }
`;

export const ShowAll = styled.button`
  min-height: ${({ theme }) => theme.sizes.btnLg};
  margin-top: ${({ theme }) => theme.spacing.sm};
  padding: 0;
  border: none;
  background: none;
  color: ${({ theme }) => theme.colors.textLink};
  font: inherit;
  font-size: ${({ theme }) => theme.fontSizes.body};
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;
