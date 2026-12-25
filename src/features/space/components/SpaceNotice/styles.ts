import styled from "styled-components";

export const FreeSpaceButton = styled.button`
  background: ${({ theme }) => theme.colors.btnActionBg};
  border: none;
  color: ${({ theme }) => theme.colors.bgVoid};
  cursor: pointer;
  padding: ${({ theme }) => theme.spacing.s5} ${({ theme }) => theme.spacing.s14};
  border-radius: ${({ theme }) => theme.radii.sm};
  font-size: ${({ theme }) => theme.fontSizes.sub};
  font-family: inherit;
  font-weight: bold;
  min-height: ${({ theme }) => theme.sizes.inputMd};

  &:hover {
    background: ${({ theme }) => theme.colors.btnActionBgHover};
  }
`;

export const DismissButton = styled.button`
  background: none;
  border: 1px solid ${({ theme }) => theme.colors.borderForm};
  color: ${({ theme }) => theme.colors.textBody};
  cursor: pointer;
  padding: ${({ theme }) => theme.spacing.xs} ${({ theme }) => theme.spacing.s10};
  border-radius: ${({ theme }) => theme.radii.sm};
  font-size: ${({ theme }) => theme.fontSizes.sub};
  font-family: inherit;
  min-height: ${({ theme }) => theme.sizes.inputMd};

  &:hover {
    border-color: ${({ theme }) => theme.colors.textSecondaryLink};
    color: ${({ theme }) => theme.colors.textPrimary};
  }
`;
