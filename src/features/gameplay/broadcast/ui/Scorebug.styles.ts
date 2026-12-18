import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

/** Read-only in-viewport information: free-camera drags and game controls
 * remain interactive beneath the overlay. */
export const ScorebugShell = styled.section`
  position: absolute;
  inset-block-start: ${({ theme }) => theme.spacing.sm};
  inset-inline-start: ${({ theme }) => theme.spacing.sm};
  z-index: 2;
  box-sizing: border-box;
  width: min(25rem, calc(100% - 2 * ${({ theme }) => theme.spacing.sm}));
  overflow: hidden;
  pointer-events: none;
  background: ${({ theme }) => theme.colors.bgGameDeep};
  border: 1px solid ${({ theme }) => theme.colors.borderPanel};
  border-radius: ${({ theme }) => theme.radii.md};
  box-shadow: 0 2px 10px ${({ theme }) => theme.colors.shadowDark};
  color: ${({ theme }) => theme.colors.textPrimary};
  font-family: ${({ theme }) => theme.fonts.sans};
  font-size: ${({ theme }) => theme.fontSizes.base};
  line-height: 1.25;

  ${mq.mobile} {
    inset-block-start: ${({ theme }) => theme.spacing.xs};
    inset-inline-start: ${({ theme }) => theme.spacing.xs};
    width: min(23rem, calc(100% - 2 * ${({ theme }) => theme.spacing.xs}));
    font-size: ${({ theme }) => theme.fontSizes.sm};
  }
`;

export const MainStrip = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) max-content max-content;
  align-items: stretch;
`;

export const TeamScores = styled.ul`
  display: grid;
  grid-template-rows: repeat(2, minmax(0, 1fr));
  min-width: 0;
  padding: 0;
  margin: 0;
  list-style: none;
`;

export const TeamScoreRow = styled.li<{ $color?: string }>`
  display: grid;
  grid-template-columns: minmax(0, 1fr) max-content;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.xs};
  min-width: 0;
  padding: ${({ theme }) => `${theme.spacing.xs} ${theme.spacing.sm}`};
  border-inline-start: ${({ theme, $color }) => `4px solid ${$color ?? theme.colors.borderForm}`};
  background: ${({ theme }) => theme.colors.bgSurface};

  & + & {
    border-block-start: 1px solid ${({ theme }) => theme.colors.borderDark};
  }
`;

export const TeamName = styled.span`
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 650;
`;

export const ScoreValue = styled.span`
  min-width: 2ch;
  text-align: end;
  font-size: ${({ theme }) => theme.fontSizes.dialogTitle};
  font-weight: 750;
  font-variant-numeric: tabular-nums;
  color: ${({ theme }) => theme.colors.textScore};

  ${mq.mobile} {
    font-size: ${({ theme }) => theme.fontSizes.display};
  }
`;

export const CountColumn = styled.div`
  min-width: 0;
  display: grid;
  justify-content: center;
  align-content: center;
  justify-items: center;
  gap: ${({ theme }) => theme.spacing.xxs};
  padding: ${({ theme }) => `${theme.spacing.xs} ${theme.spacing.sm}`};
  border-inline-start: 1px solid ${({ theme }) => theme.colors.borderPanel};
  font-variant-numeric: tabular-nums;

  ${mq.mobile} {
    padding-inline: ${({ theme }) => theme.spacing.s6};
  }
`;

export const InningLabel = styled.span`
  font-weight: 750;
  color: ${({ theme }) => theme.colors.accentBright};
  white-space: nowrap;
`;

export const Count = styled.span`
  font-weight: 700;
  white-space: nowrap;
`;

export const CountLine = styled.div`
  display: flex;
  align-items: baseline;
  gap: ${({ theme }) => theme.spacing.xs};
`;

export const Outs = styled.span`
  padding-inline-start: ${({ theme }) => theme.spacing.xs};
  border-inline-start: 1px solid ${({ theme }) => theme.colors.borderPanel};
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.xs};
  white-space: nowrap;
`;

export const Bases = styled.ul`
  display: grid;
  grid-template-columns: repeat(3, ${({ theme }) => theme.spacing.s14});
  grid-template-rows: repeat(2, ${({ theme }) => theme.spacing.s14});
  align-content: center;
  justify-content: center;
  align-items: center;
  justify-items: center;
  gap: ${({ theme }) => theme.spacing.xs};
  margin: 0;
  padding: ${({ theme }) => theme.spacing.sm};
  border-inline-start: 1px solid ${({ theme }) => theme.colors.borderPanel};
  list-style: none;

  ${mq.mobile} {
    padding-inline: ${({ theme }) => theme.spacing.s6};
  }
`;

export const Base = styled.li<{ $base: 1 | 2 | 3; $occupied: boolean }>`
  grid-column: ${({ $base }) => 4 - $base};
  grid-row: ${({ $base }) => ($base === 2 ? 1 : 2)};
  box-sizing: border-box;
  height: ${({ theme }) => theme.spacing.s14};
  width: ${({ theme }) => theme.spacing.s14};
  transform: rotate(45deg);
  border: 1px solid
    ${({ $occupied, theme }) => ($occupied ? theme.colors.accentBright : theme.colors.textScoreDim)};
  border-radius: ${({ theme }) => theme.radii.xxs};
  background: ${({ $occupied, theme }) =>
    $occupied ? theme.colors.accentBright : theme.colors.bgSurface};
`;

export const PlayerStrip = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  border-block-start: 1px solid ${({ theme }) => theme.colors.borderPanel};
  background: ${({ theme }) => theme.colors.bgGame};
`;

export const PlayerInfo = styled.div`
  display: flex;
  align-items: baseline;
  gap: ${({ theme }) => theme.spacing.xs};
  padding: ${({ theme }) => `${theme.spacing.xs} ${theme.spacing.sm}`};
  min-width: 0;

  & + & {
    border-inline-start: 1px solid ${({ theme }) => theme.colors.borderPanel};
  }

  ${mq.mobile} {
    gap: ${({ theme }) => theme.spacing.xxs};
    padding-inline: ${({ theme }) => theme.spacing.s6};
  }
`;

export const DataLabel = styled.span`
  font-size: ${({ theme }) => theme.fontSizes.xs};
  font-weight: 650;
  color: ${({ theme }) => theme.colors.textScoreHeader};
  white-space: nowrap;
`;

export const PlayerName = styled.span`
  min-width: 0;
  flex: 1 1 auto;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  font-weight: 650;
`;

export const PitchCount = styled.span`
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
  color: ${({ theme }) => theme.colors.textScore};
  font-size: ${({ theme }) => theme.fontSizes.xs};
`;

export const RunnerStrip = styled.ul<{ $count: number }>`
  display: grid;
  grid-template-columns: repeat(${({ $count }) => $count}, minmax(0, 1fr));
  gap: ${({ theme }) => theme.spacing.xxs} ${({ theme }) => theme.spacing.sm};
  align-items: center;
  list-style: none;
  margin: 0;
  padding: ${({ theme }) => `${theme.spacing.xs} ${theme.spacing.sm}`};
  border-block-start: 1px solid ${({ theme }) => theme.colors.borderPanel};
  background: ${({ theme }) => theme.colors.bgGame};
  font-size: ${({ theme }) => theme.fontSizes.xs};
`;

export const RunnerInfo = styled.li`
  display: flex;
  min-width: 0;
  max-width: 100%;
  gap: ${({ theme }) => theme.spacing.xs};
  align-items: baseline;
`;

/** When all three bases are occupied, surnames fit a narrow scorebug
 * better than first-name fragments; the complete identity stays on the row. */
export const RunnerFullName = styled.span<{ $compact: boolean }>`
  ${mq.mobile} {
    display: ${({ $compact }) => ($compact ? "none" : "inline")};
  }
`;

export const RunnerCompactName = styled.span`
  display: none;
  ${mq.mobile} {
    display: inline;
  }
`;

export const GraphicStrip = styled.div<{ $color?: string }>`
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  align-items: start;
  gap: ${({ theme }) => theme.spacing.sm};
  border-block-start: 1px solid ${({ theme }) => theme.colors.borderPanel};
  border-inline-start: ${({ theme, $color }) => `4px solid ${$color ?? theme.colors.accentBright}`};
  padding: ${({ theme }) => `${theme.spacing.xs} ${theme.spacing.sm}`};
  background: ${({ theme }) => theme.colors.bgSurface};
  font-size: ${({ theme }) => theme.fontSizes.xs};

  ${mq.mobile} {
    gap: ${({ theme }) => theme.spacing.xs};
    padding-inline: ${({ theme }) => theme.spacing.s6};
  }
`;

export const GraphicLabel = styled.span`
  padding-block-start: ${({ theme }) => theme.spacing.xxs};
  font-weight: 700;
  color: ${({ theme }) => theme.colors.accentBright};
  letter-spacing: ${({ theme }) => theme.letterSpacing.tight};
  text-transform: uppercase;
`;

export const GraphicTitle = styled.span`
  font-weight: 750;
  overflow-wrap: anywhere;
`;

export const GraphicDetail = styled.span`
  overflow-wrap: anywhere;
  color: ${({ theme }) => theme.colors.textMuted};
`;
