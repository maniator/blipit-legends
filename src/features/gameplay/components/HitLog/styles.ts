import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

import { LogHeadingRow } from "../PanelControls/styles";

export { PanelToggle as Toggle } from "../PanelControls/styles";

export const HeadingRow = styled(LogHeadingRow)`
  ${mq.noHover} {
    position: static;
  }
`;

export const Area = styled.div`
  overflow-y: auto;
  max-height: 200px;
  ${mq.mobile} {
    max-height: none;
  }
`;

export const Entry = styled.div`
  font-size: ${({ theme }) => theme.fontSizes.label};
  padding: ${({ theme }) => theme.spacing.s3} ${({ theme }) => theme.spacing.s5};
  color: ${({ theme }) => theme.colors.textLight};
  display: flex;
  gap: ${({ theme }) => theme.spacing.s6};
  align-items: baseline;
  ${mq.notMobile} {
    font-size: ${({ theme }) => theme.fontSizes.base};
  }
`;

export const Label = styled.span<{ $hr?: boolean }>`
  font-weight: bold;
  color: ${({ $hr, theme }) => ($hr ? theme.colors.accentPrimary : theme.colors.textScoreHeader)};
  min-width: 22px;
`;

export const Runs = styled.span`
  color: ${({ theme }) => theme.colors.textDanger};
  font-size: ${({ theme }) => theme.fontSizes.sm};
`;

export const EmptyState = styled.div`
  color: ${({ theme }) => theme.colors.textDimmer};
  font-size: ${({ theme }) => theme.fontSizes.label};
  padding: ${({ theme }) => theme.spacing.s6} ${({ theme }) => theme.spacing.s5};
`;
