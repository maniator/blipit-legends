import styled from "styled-components";

export const Title = styled.h1`
  color: ${({ theme }) => theme.colors.accentPrimary};
  font-size: ${({ theme }) => theme.fontSizes.xl};
  margin: 0 0 ${({ theme }) => theme.spacing.md};
`;

export const Text = styled.p`
  color: ${({ theme }) => theme.colors.textBody};
  font-size: ${({ theme }) => theme.fontSizes.md};
  line-height: 1.5;
  margin: 0 0 ${({ theme }) => theme.spacing.lg};
`;

export const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.md};
  margin-bottom: ${({ theme }) => theme.spacing.xl};
`;

export const ActionButton = styled.button<{ $variant: "primary" | "secondary" | "danger" }>`
  background: ${({ theme, $variant }) =>
    $variant === "primary" ? theme.colors.accentPrimary : "none"};
  border: 1px solid
    ${({ theme, $variant }) =>
      ({
        primary: theme.colors.accentPrimary,
        secondary: theme.colors.borderForm,
        danger: theme.colors.borderDanger,
      })[$variant]};
  color: ${({ theme, $variant }) =>
    ({
      primary: theme.colors.bgSurface,
      secondary: theme.colors.textBody,
      danger: theme.colors.dangerText,
    })[$variant]};
  border-radius: ${({ theme }) => theme.radii.pill};
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.xl};
  min-height: 44px;
  font-family: inherit;
  font-size: ${({ theme }) => theme.fontSizes.md};
  cursor: pointer;

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.textLink};
    outline-offset: 2px;
  }
`;

export const Details = styled.p`
  color: ${({ theme }) => theme.colors.textHint};
  font-size: ${({ theme }) => theme.fontSizes.sm};

  a {
    color: ${({ theme }) => theme.colors.textLink};
  }
`;
