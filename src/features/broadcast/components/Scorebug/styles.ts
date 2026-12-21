import styled from "styled-components";

import { cq } from "../containerQueries";
import { focusRing, panelSurface } from "../shared.styles";

export const Bug = styled.section`
  ${panelSurface}
  position: relative;
  pointer-events: auto;
  width: 312px;
  max-width: 100%;
  overflow: hidden;
  border-radius: ${({ theme }) => theme.radii.lg};
  font-variant-numeric: tabular-nums;
  line-height: 1.2;

  ${cq.short} {
    width: 264px;
  }
  /* One line across the top, so the picture keeps the height. */
  ${cq.narrow} {
    width: 100%;
  }
`;

export const Situation = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto auto;
  align-items: stretch;
`;

export const Teams = styled.div`
  display: grid;
  grid-auto-rows: 1fr;

  ${cq.narrow} {
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  }
`;

export const TeamRow = styled.div<{ $color: string; $ink: string }>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.s6};
  min-width: 0;
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.sm};
  background: ${({ $color }) => $color};
  color: ${({ $ink }) => $ink};
  box-shadow: inset -1px 0 0 ${({ theme }) => theme.colors.borderWhiteAlpha};

  & + & {
    border-top: 1px solid ${({ theme }) => theme.colors.borderWhiteAlpha};

    ${cq.narrow} {
      border-top: 0;
    }
  }
`;

export const Abbreviation = styled.span`
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: ${({ theme }) => theme.fontSizes.lg};
  font-weight: 800;
  letter-spacing: ${({ theme }) => theme.letterSpacing.tight};
`;

export const Score = styled.span`
  min-width: 1.2em;
  text-align: right;
  font-size: ${({ theme }) => theme.fontSizes.f20};
  font-weight: 800;
`;

export const Cell = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.xs};
  min-width: 48px;
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.sm};

  ${cq.narrow} {
    min-width: 0;
    padding: 0 ${({ theme }) => theme.spacing.s6};
    gap: ${({ theme }) => theme.spacing.xxs};
  }
`;

export const Inning = styled.span`
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.xs};
  font-size: ${({ theme }) => theme.fontSizes.dialogTitle};
  font-weight: 800;
`;

export const HalfArrow = styled.span<{ $down: boolean }>`
  width: 0;
  height: 0;
  border: 5px solid transparent;
  border-bottom: 8px solid ${({ theme }) => theme.colors.accentBright};
  border-top: 0;
  transform: ${({ $down }) => ($down ? "rotate(180deg)" : "none")};
`;

export const Count = styled.span`
  font-size: ${({ theme }) => theme.fontSizes.dialogTitle};
  font-weight: 800;
`;

export const Outs = styled.span`
  display: inline-flex;
  gap: ${({ theme }) => theme.spacing.xs};
`;

export const OutLamp = styled.span<{ $on: boolean }>`
  width: 9px;
  height: 9px;
  border-radius: 50%;
  border: 1.5px solid ${({ $on, theme }) => ($on ? theme.colors.bsoOut : theme.colors.textDimmer)};
  background: ${({ $on, theme }) => ($on ? theme.colors.bsoOut : "transparent")};
`;

export const BasesButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  min-width: 52px;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: 0 ${({ theme }) => theme.spacing.xs};
  background: transparent;
  border: 0;
  color: inherit;
  cursor: pointer;
  ${focusRing}
  &:focus-visible {
    outline-offset: -3px;
  }
  &:disabled {
    cursor: default;
  }
`;

export const Matchup = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
  border-top: 1px solid ${({ theme }) => theme.colors.borderPanel};
  font-size: ${({ theme }) => theme.fontSizes.base};
`;

export const Player = styled.span`
  display: flex;
  align-items: baseline;
  gap: ${({ theme }) => theme.spacing.s5};
  min-width: 0;
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.sm};

  ${cq.narrow} {
    padding: ${({ theme }) => theme.spacing.xxs} ${({ theme }) => theme.spacing.sm};
  }
`;

export const Role = styled.span`
  color: ${({ theme }) => theme.colors.textScoreHeader};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: 700;
`;

export const Name = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
`;

export const PitchCount = styled.span`
  margin-left: auto;
  color: ${({ theme }) => theme.colors.accentBright};
  font-weight: 700;
`;

export const Runners = styled.ul<{ $open: boolean }>`
  display: ${({ $open }) => ($open ? "grid" : "none")};
  margin: 0;
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.sm};
  list-style: none;
  border-top: 1px solid ${({ theme }) => theme.colors.borderPanel};
  font-size: ${({ theme }) => theme.fontSizes.base};

  ${cq.roomy} {
    display: grid;
  }
`;

export const Runner = styled.li`
  display: flex;
  align-items: baseline;
  gap: ${({ theme }) => theme.spacing.s6};
  min-width: 0;

  > :first-child {
    flex: 0 0 2em;
  }
`;
