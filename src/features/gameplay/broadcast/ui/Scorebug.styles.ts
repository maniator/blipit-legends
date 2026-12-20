import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

/** The camera always has its own row, even on narrow or short viewports. */
export const ScorebugShell = styled.section`
  grid-row: 1;
  position: relative;
  /* Expanded details cross into the camera row. Keep the Manage button
     below them until Close, Escape or focus moving to the decision. */
  z-index: 4;
  display: grid;
  grid-template-columns: minmax(0, 1fr);
  background: ${({ theme }) => theme.colors.bgGameDeep};
  color: ${({ theme }) => theme.colors.textPrimary};
  font-family: ${({ theme }) => theme.fonts.sans};
  font-size: ${({ theme }) => theme.fontSizes.base};
  line-height: 1.2;

  ${mq.notMobile} {
    grid-template-columns: minmax(300px, 50%) minmax(0, 1fr);
  }
`;

export const MainStrip = styled.div`
  display: grid;
  grid-template-columns: minmax(0, 1fr) repeat(3, max-content);
  align-items: center;

  ${mq.notMobile} {
    grid-row: span 2;
  }
`;

export const FullName = styled.span`
  ${mq.mobile} {
    display: none;
  }
`;

export const CompactName = styled.span`
  display: none;
  ${mq.mobile} {
    display: inline;
  }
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
  padding: ${({ theme }) => `${theme.spacing.xxs} ${theme.spacing.s6}`};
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
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.sm};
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
  grid-template-columns: minmax(0, 56%) minmax(0, 1fr);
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
    padding: ${({ theme }) => theme.spacing.s3} ${({ theme }) => theme.spacing.s6};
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

export const GraphicStrip = styled.div<{ $color?: string }>`
  display: grid;
  grid-template-columns: max-content minmax(0, 1fr);
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  border-block-start: 1px solid ${({ theme }) => theme.colors.borderPanel};
  border-inline-start: ${({ theme, $color }) => `4px solid ${$color ?? theme.colors.accentBright}`};
  padding: ${({ theme }) => `${theme.spacing.xs} ${theme.spacing.sm}`};
  background: ${({ theme }) => theme.colors.bgSurface};
  font-size: ${({ theme }) => theme.fontSizes.xs};

  & > div {
    overflow: hidden;
    white-space: nowrap;
    text-overflow: ellipsis;
  }
  ${mq.mobile} {
    gap: ${({ theme }) => theme.spacing.xs};
    padding: ${({ theme }) => theme.spacing.s3} ${({ theme }) => theme.spacing.s6};
  }
`;

export const GraphicLabel = styled.span`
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
