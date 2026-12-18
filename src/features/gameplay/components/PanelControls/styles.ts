import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

/** The stats and log headings share the same compact buttons and focus treatment. */
export const PanelToggle = styled.button`
  background: none;
  border: none;
  color: ${({ theme }) => theme.colors.textDimmer};
  font-size: ${({ theme }) => theme.fontSizes.sm};
  cursor: pointer;
  padding: 0 ${({ theme }) => theme.spacing.xxs};
  &:hover {
    color: ${({ theme }) => theme.colors.textMuted};
  }
  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: -2px;
  }
  ${mq.noHover} {
    min-width: ${({ theme }) => theme.sizes.btnLg};
    min-height: ${({ theme }) => theme.sizes.btnLg};
    color: ${({ theme }) => theme.colors.textLink};
  }
`;

export const LogHeadingRow = styled.div`
  display: flex;
  align-items: center;
  justify-content: space-between;
  font-size: ${({ theme }) => theme.fontSizes.label};
  text-transform: uppercase;
  letter-spacing: ${({ theme }) => theme.letterSpacing.widest};
  color: ${({ theme }) => theme.colors.textSubdued};
  margin-bottom: ${({ theme }) => theme.spacing.s6};
  padding-bottom: ${({ theme }) => theme.spacing.xs};
  border-bottom: 1px solid ${({ theme }) => theme.colors.borderLog};
  background: ${({ theme }) => theme.colors.bgVoid};
  position: sticky;
  top: 0;
  z-index: 1;
`;
