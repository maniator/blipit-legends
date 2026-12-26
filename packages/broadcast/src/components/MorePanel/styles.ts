import styled, { css } from "styled-components";

import { focusRing } from "../shared.styles";

export const List = styled.ul`
  margin: 0;
  padding: ${({ theme }) => theme.spacing.xs} 0;
  list-style: none;
`;

const row = css`
  display: flex;
  align-items: center;
  gap: ${({ theme }) => theme.spacing.md};
  width: 100%;
  min-height: ${({ theme }) => theme.sizes.btnXl};
  padding: ${({ theme }) => theme.spacing.xs} 0;

  svg {
    flex-shrink: 0;
  }
`;

export const ActionRow = styled.button`
  ${row}
  background: transparent;
  border: 0;
  border-radius: ${({ theme }) => theme.radii.lg};
  color: ${({ theme }) => theme.colors.textPrimary};
  font: inherit;
  text-align: left;
  cursor: pointer;

  &:hover:not(:disabled) {
    background: ${({ theme }) => theme.colors.helpButtonBgHover};
  }
  &:disabled {
    opacity: 0.6;
    cursor: default;
  }
  ${focusRing}
`;

export const ChoiceRow = styled.div`
  ${row}

  select {
    max-width: 50%;
  }
`;

export const Words = styled.span`
  flex: 1;
  min-width: 0;
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 700;
`;

export const Note = styled.span`
  display: block;
  font-weight: 400;
`;
