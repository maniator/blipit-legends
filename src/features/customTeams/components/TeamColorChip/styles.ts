import styled from "styled-components";

export const Chip = styled.span`
  display: inline-block;
  forced-color-adjust: none;
  width: ${({ theme }) => theme.spacing.s18};
  height: ${({ theme }) => theme.spacing.s18};
  margin-right: ${({ theme }) => theme.spacing.sm};
  vertical-align: text-bottom;
  border: 1px solid ${({ theme }) => theme.colors.borderWhiteAlpha};
  border-radius: ${({ theme }) => theme.radii.full};
`;
