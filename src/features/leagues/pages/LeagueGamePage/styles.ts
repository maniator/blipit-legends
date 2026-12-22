import styled from "styled-components";

export const NoticeTitle = styled.h1`
  font-size: ${({ theme }) => theme.fontSizes.h1};
  color: ${({ theme }) => theme.colors.textPrimary};
  margin: 0 0 ${({ theme }) => theme.spacing.md};

  /* Focused by the page, not by the player. */
  &:focus {
    outline: none;
  }
`;

export const NoticeText = styled.p`
  font-size: ${({ theme }) => theme.fontSizes.body};
  color: ${({ theme }) => theme.colors.textBody};
  line-height: 1.5;
  margin: 0 0 ${({ theme }) => theme.spacing.xl};
`;

export const ChoiceRow = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${({ theme }) => theme.spacing.md};
`;

export const NoticeButton = styled.button<{ $primary: boolean }>`
  ${({ $primary }) => $primary && "--icon-accent: currentColor;"}
  min-height: 44px;
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.xl};
  border-radius: ${({ theme }) => theme.radii.pill};
  border: 1px solid
    ${({ theme, $primary }) => ($primary ? theme.colors.accentPrimary : theme.colors.borderForm)};
  background: ${({ theme, $primary }) => ($primary ? theme.colors.accentPrimary : "transparent")};
  color: ${({ theme, $primary }) =>
    $primary ? theme.colors.btnPrimaryText : theme.colors.textSecondaryLink};
  font-family: inherit;
  font-size: ${({ theme }) => theme.fontSizes.body};
  font-weight: 600;
  cursor: pointer;

  &:hover {
    opacity: 0.85;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;

export const StarterList = styled.fieldset`
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.lg};
  margin: 0 0 ${({ theme }) => theme.spacing.xl};
  padding: ${({ theme }) => theme.spacing.sm} ${({ theme }) => theme.spacing.lg};
  max-width: 480px;

  legend {
    color: ${({ theme }) => theme.colors.textPrimary};
    font-weight: 600;
    padding: 0 ${({ theme }) => theme.spacing.sm};
  }
`;

export const StarterOption = styled.label<{ $isDisabled: boolean }>`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  min-height: 44px;
  color: ${({ theme, $isDisabled }) =>
    $isDisabled ? theme.colors.textHint : theme.colors.textPrimary};
  cursor: ${({ $isDisabled }) => ($isDisabled ? "not-allowed" : "pointer")};

  input {
    flex-shrink: 0;
    color-scheme: dark;
    accent-color: ${({ theme }) => theme.colors.accentPrimary};
    width: 18px;
    height: 18px;
    margin: 0;
  }
`;

export const StarterName = styled.span`
  font-weight: 600;
`;

export const StarterStats = styled.span`
  display: block;
  white-space: nowrap;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  font-weight: 400;
  color: ${({ theme }) => theme.colors.textHint};
`;

export const StarterRest = styled.span`
  margin-left: auto;
  text-align: right;
  font-size: ${({ theme }) => theme.fontSizes.sm};
  color: ${({ theme }) => theme.colors.textHint};
`;
