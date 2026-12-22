import styled from "styled-components";

/** As wide as two digits, so that names in a list line up. */
export const Muted = styled.span`
  display: inline-block;
  min-width: 2ch;
  color: ${({ theme }) => theme.colors.textHint};
  font-weight: 400;
  font-variant-numeric: tabular-nums;
`;
