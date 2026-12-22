import styled from "styled-components";

/**
 * Sits on the line of text beside it and grows with it. The page gives every element its own
 * white (index.scss), so the colors have to be inherited by name.
 */
export const Drawing = styled.svg<{ $size?: number }>`
  flex-shrink: 0;
  width: ${({ $size }) => ($size ? `${$size}px` : "1.3em")};
  height: ${({ $size }) => ($size ? `${$size}px` : "1.3em")};
  vertical-align: ${({ $size }) => ($size ? "middle" : "-0.28em")};
  color: inherit;

  path {
    color: inherit;
    fill: currentColor;
    fill-rule: evenodd;
  }
`;

/** A button filled with the accent color sets --icon-accent to currentColor, or this part is lost. */
export const Accent = styled.path`
  && {
    fill: var(--icon-accent, ${({ theme }) => theme.colors.accentPrimary});
  }
`;
