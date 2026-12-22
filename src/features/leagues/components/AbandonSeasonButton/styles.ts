import styled from "styled-components";

/** Quiet, because it stands next to the buttons that go on with the season. */
export const AbandonButton = styled.button`
  min-height: ${({ theme }) => theme.sizes.btnXl};
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.lg};
  border: none;
  border-radius: ${({ theme }) => theme.radii.lg};
  background: none;
  color: ${({ theme }) => theme.colors.dangerText};
  font-family: inherit;
  font-size: ${({ theme }) => theme.fontSizes.body};
  cursor: pointer;

  &:hover {
    background: ${({ theme }) => theme.colors.dangerHoverBg};
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

export const DangerButton = styled.button`
  background: none;
  border: 1px solid ${({ theme }) => theme.colors.borderDanger};
  color: ${({ theme }) => theme.colors.dangerText};
  border-radius: ${({ theme }) => theme.radii.pill};
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.xl};
  font-family: inherit;
  font-size: ${({ theme }) => theme.fontSizes.md};
  cursor: pointer;
  position: relative;

  &::before {
    content: "";
    position: absolute;
    inset: -6px;
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  &:hover:not(:disabled) {
    background: ${({ theme }) => theme.colors.dangerHoverBg};
    border-color: ${({ theme }) => theme.colors.dangerHoverBorder};
  }
`;

export const CancelButton = styled.button`
  background: none;
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  color: ${({ theme }) => theme.colors.textBody};
  border-radius: ${({ theme }) => theme.radii.pill};
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.xl};
  font-family: inherit;
  font-size: ${({ theme }) => theme.fontSizes.md};
  cursor: pointer;
  position: relative;

  &::before {
    content: "";
    position: absolute;
    inset: -6px;
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  &:hover:not(:disabled) {
    border-color: ${({ theme }) => theme.colors.accentPrimary};
    color: ${({ theme }) => theme.colors.textLink};
  }
`;

export const AbandonDialog = styled.dialog`
  background: ${({ theme }) => theme.colors.bgSurface};
  color: ${({ theme }) => theme.colors.textDialog};
  border: 1px solid ${({ theme }) => theme.colors.borderDanger};
  border-radius: ${({ theme }) => theme.radii.dialog};
  padding: ${({ theme }) => theme.spacing.xl};
  max-width: min(400px, 92vw);
  width: 100%;

  &::backdrop {
    background: ${({ theme }) => theme.colors.overlayDark};
  }
`;

export const AbandonDialogActions = styled.div`
  display: flex;
  gap: ${({ theme }) => theme.spacing.md};
  justify-content: flex-end;
  margin-top: ${({ theme }) => theme.spacing.lg};
`;

export const AbandonError = styled.p`
  color: ${({ theme }) => theme.colors.dangerText};
  margin: ${({ theme }) => theme.spacing.md} 0 0;
`;

export const AbandonTitle = styled.h2`
  overflow-wrap: anywhere;
  margin: 0 0 ${({ theme }) => theme.spacing.md};
`;
