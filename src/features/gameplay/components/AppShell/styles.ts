import { mq } from "@shared/utils/mediaQueries";
import styled from "styled-components";

/** Fixed frosted-glass volume bar shown on all non-game routes. */
export const AppVolumeBar = styled.div`
  position: fixed;
  /* Above the notice of a new version, so that the notice never hides what has the focus. */
  bottom: var(--update-notice-height, 0px);
  left: 0;
  right: 0;
  z-index: 20;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: ${({ theme }) => theme.spacing.lg};
  flex-wrap: wrap;
  padding: ${({ theme }) => theme.spacing.s10} ${({ theme }) => theme.spacing.lg}
    calc(${({ theme }) => theme.spacing.s10} + env(safe-area-inset-bottom))
    ${({ theme }) => theme.spacing.lg};
  background: ${({ theme }) => theme.colors.overlayLight};
  backdrop-filter: blur(6px);
  -webkit-backdrop-filter: blur(6px);
`;

export const ShellMenuButton = styled.button`
  position: fixed;
  top: ${({ theme }) => theme.spacing.md};
  right: ${({ theme }) => theme.spacing.md};
  z-index: 25;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.md};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.pill};
  background: ${({ theme }) => theme.colors.bgNavSection};
  color: ${({ theme }) => theme.colors.textLink};
  display: inline-flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.sm};
  font-family: inherit;
  font-size: ${({ theme }) => theme.fontSizes.md};
  cursor: pointer;
  backdrop-filter: blur(4px);
  -webkit-backdrop-filter: blur(4px);

  &:hover {
    background: ${({ theme }) => theme.colors.bgFormAlpha60};
    color: ${({ theme }) => theme.colors.textPrimary};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }

  ${mq.mobile} {
    top: ${({ theme }) => theme.spacing.sm};
    right: ${({ theme }) => theme.spacing.sm};
  }
`;

export const MenuSectionTitle = styled.h3`
  margin: 0 0 ${({ theme }) => theme.spacing.sm};
  color: ${({ theme }) => theme.colors.textHint};
  font-size: ${({ theme }) => theme.fontSizes.sub};
  font-weight: 600;
  letter-spacing: ${({ theme }) => theme.letterSpacing.wide};
  text-transform: uppercase;
`;

export const MenuItemList = styled.ul`
  list-style: none;
  margin: 0 0 ${({ theme }) => theme.spacing.lg};
  padding: 0;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.sm};
`;

export const MenuItemButton = styled.button`
  width: 100%;
  min-height: ${({ theme }) => theme.sizes.btnXl};
  padding: ${({ theme }) => theme.spacing.md};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.md};
  background: ${({ theme }) => theme.colors.bgInputSm};
  color: ${({ theme }) => theme.colors.textBody};
  font-family: inherit;
  text-align: left;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.xs};

  &[aria-current="page"] {
    border-color: ${({ theme }) => theme.colors.accentPrimary};
    background: ${({ theme }) => theme.colors.bgSuccess};
  }

  &:hover {
    border-color: ${({ theme }) => theme.colors.textSecondaryLink};
    color: ${({ theme }) => theme.colors.textPrimary};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

export const MenuItemText = styled.span`
  font-size: ${({ theme }) => theme.fontSizes.body};
  font-weight: 600;
`;

export const MenuItemMeta = styled.span`
  font-size: ${({ theme }) => theme.fontSizes.sub};
  color: ${({ theme }) => theme.colors.textMuted};
`;
