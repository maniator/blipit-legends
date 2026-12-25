import styled from "styled-components";

/** Whose eyes these are, on a line of its own above the buttons. */
export const Who = styled.span`
  flex-basis: 100%;
  text-align: right;
  font-weight: 700;
  color: ${({ theme }) => theme.colors.textPrimary};
  text-shadow: 0 1px 4px rgba(0, 0, 0, 0.9);
`;
