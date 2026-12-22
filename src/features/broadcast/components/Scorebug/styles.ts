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

  /* A corner box on every screen. Phones get the smallest one that is still easy to read. */
  ${cq.phone} {
    width: 172px;
  }
`;

export const Situation = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto auto auto;
  align-items: stretch;

  /* Inning above count, beside the bases. */
  ${cq.phone} {
    grid-template: 1fr 1fr / minmax(0, 1fr) auto auto;

    > :first-child,
    > button {
      grid-row: 1 / -1;
    }
    > button {
      grid-column: 2;
    }
    > button ~ div,
    > div:nth-child(2) {
      grid-column: 3;
    }
  }
`;

export const Teams = styled.div`
  display: grid;
  grid-auto-rows: 1fr;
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
  }
  ${cq.phone} {
    padding: 0 ${({ theme }) => theme.spacing.s6};
  }
`;

/** A phone has no room for it beside three letters. */
export const BugLogo = styled.span`
  display: flex;

  ${cq.phone} {
    display: none;
  }
`;

export const Abbreviation = styled.span`
  color: inherit;
  flex: 1;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-size: ${({ theme }) => theme.fontSizes.lg};
  font-weight: 800;
  letter-spacing: ${({ theme }) => theme.letterSpacing.tight};
`;

export const Score = styled.span`
  color: inherit;
  min-width: 1.2em;
  text-align: right;
  font-size: ${({ theme }) => theme.fontSizes.f20};

  ${cq.phone} {
    font-size: ${({ theme }) => theme.fontSizes.dialogTitle};
  }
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

  ${cq.phone} {
    min-width: 0;
    padding: 0 ${({ theme }) => theme.spacing.s6} 0 0;
    gap: 0;
  }
`;

/** "FINAL/10": the only thing beside the score, so it stands between both teams. */
export const FinalCell = styled(Cell)`
  ${cq.phone} {
    grid-row: 1 / -1;
    padding: 0 ${({ theme }) => theme.spacing.s6};
  }
`;

export const Inning = styled.span`
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.xs};
  font-size: ${({ theme }) => theme.fontSizes.dialogTitle};
  font-weight: 800;

  ${cq.phone} {
    font-size: ${({ theme }) => theme.fontSizes.lg};
  }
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

  ${cq.phone} {
    font-size: ${({ theme }) => theme.fontSizes.lg};
  }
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

  ${cq.phone} {
    grid-template-columns: minmax(0, 1fr);
  }
  /* No room: the page says it below the picture. */
  ${cq.narrowInPage} {
    display: none;
  }
  ${cq.squat} {
    display: none;
  }
`;

export const Player = styled.span`
  display: flex;
  align-items: baseline;
  gap: ${({ theme }) => theme.spacing.s5};
  min-width: 0;
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.sm};

  ${cq.phone} {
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

/** Speed and kind of the last pitch, one line under the count on every size of screen. */
export const PitchLine = styled.p`
  margin: 0;
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.sm};
  border-top: 1px solid ${({ theme }) => theme.colors.borderPanel};
  color: ${({ theme }) => theme.colors.accentBright};
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-weight: 700;
  text-align: center;
  white-space: nowrap;

  ${cq.phone} {
    padding: ${({ theme }) => theme.spacing.xxs} ${({ theme }) => theme.spacing.xs};
  }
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
