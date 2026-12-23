import styled from "styled-components";

export const FoldDetails = styled.details`
  margin-top: ${({ theme }) => theme.spacing.md};

  > summary {
    cursor: pointer;
    color: ${({ theme }) => theme.colors.textSecondaryLink};
    font-size: ${({ theme }) => theme.fontSizes.base};
    /* Tall enough for a thumb. */
    padding: ${({ theme }) => theme.spacing.s14} 0;
    user-select: none;

    &:focus-visible {
      outline: 2px solid ${({ theme }) => theme.colors.accentPrimary};
      outline-offset: 2px;
      border-radius: ${({ theme }) => theme.radii.sm};
    }
  }
`;
