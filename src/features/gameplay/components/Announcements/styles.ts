import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

import { LogHeadingRow } from "../PanelControls/styles";

export { PanelToggle as Toggle } from "../PanelControls/styles";

export const HeadingRow = styled(LogHeadingRow)`
  margin-top: ${({ theme }) => theme.spacing.md};
`;

export const AnnouncementsArea = styled.div`
  overflow-y: auto;
  padding-right: ${({ theme }) => theme.spacing.sm};
  max-height: 300px;
  ${mq.noHover} {
    max-height: min(300px, 60dvh);
  }
  min-height: 60px;
`;

export const EmptyState = styled.div`
  color: ${({ theme }) => theme.colors.textDimmer};
  font-size: ${({ theme }) => theme.fontSizes.label};
  padding: ${({ theme }) => theme.spacing.s6} ${({ theme }) => theme.spacing.s5};
`;

export const Log = styled.div`
  font-size: ${({ theme }) => theme.fontSizes.label};
  padding: ${({ theme }) => theme.spacing.s3} ${({ theme }) => theme.spacing.s5};
  color: ${({ theme }) => theme.colors.textLight};
  ${mq.notMobile} {
    font-size: ${({ theme }) => theme.fontSizes.base};
  }
  ${mq.mobile} {
    font-size: ${({ theme }) => theme.fontSizes.sm};
  }
`;
