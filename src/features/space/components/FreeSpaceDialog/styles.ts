import styled from "styled-components";

export const Text = styled.p`
  margin: 0 0 ${({ theme }) => theme.spacing.md};
  color: ${({ theme }) => theme.colors.textBody};
  line-height: 1.5;
`;

export const Downloads = styled.ul`
  margin: 0 0 ${({ theme }) => theme.spacing.md};
  padding: 0;
  list-style: none;
`;

export const Row = styled.li`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.md};
  padding: ${({ theme }) => theme.spacing.sm} 0;
  border-top: 1px solid ${({ theme }) => theme.colors.borderFormAlpha30};
`;

export const About = styled.span`
  color: ${({ theme }) => theme.colors.textMuted};
  display: block;
  font-size: ${({ theme }) => theme.fontSizes.base};
`;

export const Button = styled.button`
  flex-shrink: 0;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: 0 ${({ theme }) => theme.spacing.lg};
  background: transparent;
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  border-radius: ${({ theme }) => theme.radii.md};
  color: ${({ theme }) => theme.colors.textLink};
  font: inherit;
  cursor: pointer;

  &:disabled {
    opacity: 0.5;
    cursor: default;
  }

  &:focus-visible {
    outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
    outline-offset: 2px;
  }
`;
