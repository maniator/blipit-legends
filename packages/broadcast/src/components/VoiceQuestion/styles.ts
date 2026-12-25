import styled from "styled-components";

export const Card = styled.section`
  margin: ${({ theme }) => theme.spacing.sm} 0;
  padding: ${({ theme }) => theme.spacing.md};
  background: ${({ theme }) => theme.colors.bgSurface};
  border: 1px solid ${({ theme }) => theme.colors.borderPanel};
  border-radius: ${({ theme }) => theme.radii.xl};
  color: ${({ theme }) => theme.colors.textPrimary};
  text-align: left;

  h2 {
    margin: 0;
    font-size: ${({ theme }) => theme.fontSizes.display};
  }
`;
