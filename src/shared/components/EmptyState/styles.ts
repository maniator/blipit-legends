import styled, { css } from "styled-components";

export const EmptyStateRoot = styled.div<{ $panel?: boolean }>`
  text-align: center;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  padding: ${({ theme }) => `${theme.spacing.s40} ${theme.spacing.xl}`};
  ${({ $panel }) =>
    $panel &&
    css`
      border-radius: ${({ theme }) => theme.radii.hero};
      border: 1px solid ${({ theme }) => theme.colors.borderCard};
      background: ${({ theme }) => theme.colors.bgSurface};
      color: ${({ theme }) => theme.colors.accentPrimary};
      padding: ${({ theme }) => theme.spacing.xxxl} ${({ theme }) => theme.spacing.md};
      h2 {
        font-family: ${({ theme }) => theme.fonts.heading};
        text-transform: uppercase;
        font-size: ${({ theme }) => theme.fontSizes.displaySm};
        color: ${({ theme }) => theme.colors.textDialog};
      }
      p {
        max-width: 48ch;
        font-size: ${({ theme }) => theme.fontSizes.bodyLg};
        line-height: 1.55;
        color: ${({ theme }) => theme.colors.textBody};
      }
    `}
`;

export const EmptyStateIcon = styled.div`
  color: inherit;
  display: flex;
  align-items: center;
  justify-content: center;
`;

export const EmptyStateTitle = styled.h2`
  margin: 0;
  font-size: ${({ theme }) => theme.fontSizes.h2};
  color: ${({ theme }) => theme.colors.textPrimary};
`;

export const EmptyStateBody = styled.p`
  margin: 0;
  font-size: ${({ theme }) => theme.fontSizes.body};
  color: ${({ theme }) => theme.colors.textHint};
`;

export const EmptyStateAction = styled.button`
  background: ${({ theme }) => theme.colors.accentPrimary};
  color: ${({ theme }) => theme.colors.btnPrimaryText};
  border: none;
  border-radius: ${({ theme }) => theme.radii.lg};
  padding: ${({ theme }) => `${theme.spacing.s10} ${theme.spacing.xxl}`};
  font-family: inherit;
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 600;
  cursor: pointer;
  min-height: ${({ theme }) => theme.sizes.btnLg};

  &:hover {
    opacity: 0.9;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
    border-radius: ${({ theme }) => theme.radii.lg};
  }
`;
