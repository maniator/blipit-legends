import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

export const Matchup = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  ${mq.phone} {
    gap: ${({ theme }) => theme.spacing.xs};
  }
`;

export const Club = styled.div<{ $stripe?: string }>`
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  justify-items: center;
  padding: ${({ theme }) => theme.spacing.lg};
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderCard};
  border-top: 4px solid ${({ theme, $stripe }) => $stripe ?? theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.xl};
  label {
    font-weight: 700;
    color: ${({ theme }) => theme.colors.textLink};
  }
  select {
    min-width: 0;
    margin-top: ${({ theme }) => theme.spacing.sm};
    text-overflow: ellipsis;
  }
  ${mq.phone} {
    padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.xs};
    select {
      padding-inline: ${({ theme }) => theme.spacing.xs};
    }
  }
`;

export const Swap = styled.button`
  display: grid;
  place-items: center;
  width: ${({ theme }) => theme.sizes.btnLg};
  height: ${({ theme }) => theme.sizes.btnLg};
  background: ${({ theme }) => theme.colors.bgInputSm};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  color: ${({ theme }) => theme.colors.textDialog};
  border-radius: ${({ theme }) => theme.radii.pill};
  cursor: pointer;
  &:disabled {
    cursor: default;
    opacity: 0.55;
  }
  &:hover:enabled {
    color: ${({ theme }) => theme.colors.accentBright};
    border-color: currentColor;
  }
`;

export const Empty = styled.div`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderCard};
  border-radius: ${({ theme }) => theme.radii.xl};
  padding: ${({ theme }) => theme.spacing.lg};
  font-size: ${({ theme }) => theme.fontSizes.subLg};
  line-height: 1.5;
  ${mq.phone} {
    padding: ${({ theme }) => theme.spacing.sm};
    font-size: ${({ theme }) => theme.fontSizes.base};
  }
  > svg {
    color: ${({ theme }) => theme.colors.accentPrimary};
  }
  div {
    color: ${({ theme }) => theme.colors.textMuted};
  }
  strong {
    display: block;
    color: ${({ theme }) => theme.colors.textDialog};
  }
`;
