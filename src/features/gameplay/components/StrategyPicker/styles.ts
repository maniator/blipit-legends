import styled, { css } from "styled-components";

const focusRing = css`
  &:focus-visible {
    outline: 3px solid ${({ theme }) => theme.colors.accentBright};
    outline-offset: 2px;
  }
`;

/** A row to itself: the words need the width. */
export const Picker = styled.div`
  flex: 1 1 100%;
  min-width: 0;
  text-align: left;

  > * {
    max-width: ${({ theme }) => theme.sizes.strategyPicker};
  }
`;

export const OpenButton = styled.button`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.sm};
  width: 100%;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: ${({ theme }) => theme.spacing.s6} ${({ theme }) => theme.spacing.md};
  background: ${({ theme }) => theme.colors.bgInput};
  color: ${({ theme }) => theme.colors.textPrimary};
  border: 1px solid ${({ theme }) => theme.colors.textSecondaryLink};
  border-radius: ${({ theme }) => theme.radii.lg};
  font-family: inherit;
  font-size: ${({ theme }) => theme.fontSizes.md};
  text-align: left;
  cursor: pointer;
  ${focusRing}
`;

export const Current = styled.strong`
  color: inherit;
`;

export const Arrow = styled.span<{ $open: boolean }>`
  color: inherit;
  transform: ${({ $open }) => ($open ? "rotate(180deg)" : "none")};
`;

export const Effect = styled.span`
  display: block;
  margin-top: ${({ theme }) => theme.spacing.xs};
  color: ${({ theme }) => theme.colors.textMuted};
  font-size: ${({ theme }) => theme.fontSizes.base};
  font-weight: 400;
  line-height: 1.35;
`;

export const Choices = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${({ theme }) => theme.spacing.s6};
  width: 100%;
  margin-top: ${({ theme }) => theme.spacing.sm};
`;

export const Choice = styled.button<{ $chosen: boolean }>`
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: ${({ theme }) => theme.spacing.sm};
  width: 100%;
  min-height: ${({ theme }) => theme.sizes.btnLg};
  padding: ${({ theme }) => theme.spacing.s6} ${({ theme }) => theme.spacing.md};
  background: ${({ theme }) => theme.colors.bgInput};
  color: ${({ theme }) => theme.colors.textPrimary};
  border: 2px solid
    ${({ $chosen, theme }) => ($chosen ? theme.colors.accentPrimary : theme.colors.borderForm)};
  border-radius: ${({ theme }) => theme.radii.lg};
  font-family: inherit;
  text-align: left;
  cursor: pointer;

  &:hover {
    background: ${({ theme }) => theme.colors.helpButtonBgHover};
  }
  ${focusRing}
`;

export const Name = styled.span`
  display: block;
  font-size: ${({ theme }) => theme.fontSizes.md};
  font-weight: 700;

  & + ${Effect} {
    margin-top: 0;
  }
`;

export const Mark = styled.span`
  flex-shrink: 0;
  color: ${({ theme }) => theme.colors.accentPrimary};

  svg,
  path {
    color: inherit;
  }
`;
