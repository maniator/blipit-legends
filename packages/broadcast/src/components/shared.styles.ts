import styled, { css } from "styled-components";

/** Translucent card used by every broadcast graphic. */
export const panelSurface = css`
  background: ${({ theme }) => theme.colors.bgDecisionOverlay};
  border: 1px solid ${({ theme }) => theme.colors.borderPanel};
  color: ${({ theme }) => theme.colors.textPrimary};
`;

export const focusRing = css`
  &:focus-visible {
    outline: 3px solid ${({ theme }) => theme.colors.accentBright};
    outline-offset: 2px;
  }
`;

export const SrOnly = styled.span`
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
`;

export const IconButton = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex-shrink: 0;
  min-width: ${({ theme }) => theme.sizes.btnLg};
  height: ${({ theme }) => theme.sizes.btnLg};
  padding: 0;
  background: transparent;
  border: 0;
  border-radius: ${({ theme }) => theme.radii.lg};
  color: ${({ theme }) => theme.colors.textPrimary};
  font: inherit;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: ${({ theme }) => theme.colors.helpButtonBgHover};
  }
  &[aria-pressed="true"],
  &[aria-expanded="true"] {
    color: ${({ theme }) => theme.colors.accentBright};
  }
  &:disabled {
    opacity: 0.4;
    cursor: default;
  }
  ${focusRing}
`;

export const TextButton = styled.button`
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: 0 ${({ theme }) => theme.spacing.lg};
  background: ${({ theme }) => theme.colors.accentPrimary};
  border: 0;
  border-radius: ${({ theme }) => theme.radii.pill};
  color: ${({ theme }) => theme.colors.btnPrimaryText};
  font: inherit;
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 700;
  cursor: pointer;

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
  ${focusRing}
`;

export const QuietButton = styled(TextButton)`
  background: ${({ theme }) => theme.colors.bgDecisionButton};
  color: ${({ theme }) => theme.colors.textPrimary};
`;

export const SelectBox = styled.select`
  min-height: ${({ theme }) => theme.sizes.btnLg};
  min-width: 0;
  padding: 0 ${({ theme }) => theme.spacing.sm};
  background: ${({ theme }) => theme.colors.bgInput};
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.lg};
  color: ${({ theme }) => theme.colors.textPrimary};
  font: inherit;
  /* Below 16px, iOS Safari zooms the page when a select gains focus. */
  font-size: ${({ theme }) => theme.fontSizes.display};
  cursor: pointer;
  ${focusRing}
`;
