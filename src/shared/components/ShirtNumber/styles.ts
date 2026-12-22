import styled from "styled-components";

export const Muted = styled.span`
  color: ${({ theme }) => theme.colors.textHint};
  font-weight: 400;
  font-variant-numeric: tabular-nums;
`;
