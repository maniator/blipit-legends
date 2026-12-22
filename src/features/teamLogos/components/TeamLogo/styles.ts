import styled from "styled-components";

/** Holds the logo's place from the start, so nothing moves when the drawing arrives. */
export const LogoBox = styled.span<{ $size: number; $gap: boolean }>`
  display: inline-block;
  flex: none;
  width: ${({ $size }) => $size}px;
  height: ${({ $size }) => $size}px;
  margin-right: ${({ $gap, theme }) => ($gap ? theme.spacing.s6 : 0)};
  vertical-align: middle;
  forced-color-adjust: none;
`;

export const LogoImage = styled.img`
  display: block;
  width: 100%;
  height: 100%;
`;
