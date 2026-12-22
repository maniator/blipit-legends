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
